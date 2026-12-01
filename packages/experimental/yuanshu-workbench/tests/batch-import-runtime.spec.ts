/** 通过真实动态新增验证链测试批量确认、逐行回执、取消和缓存恢复，不写线上数据。 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { Session, SessionId } from '@deepseek-ai/dsh-session'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
import { createSwaggerLookup } from '../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { BatchImports } from '../src/plugins/yuanshu-batch-import/runtime.ts'
import { ImportStorage } from '../src/plugins/yuanshu-batch-import/storage.ts'
import { executeImport } from '../src/plugins/yuanshu-batch-import/execute.ts'
import { field } from '../src/business-forms/model.ts'

const roots: string[] = []
afterEach(async () => { vi.unstubAllGlobals(); for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }) })
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'batch-runtime-')); roots.push(root)
  const path = '/api/v1/apps/shaoshi/test-imports', permission = 'test.import.create'
  const document = { paths: { [path]: { post: { operationId: 'createTestImport', summary: '新增导入测试',
    'x-yuanshu-workbench-create': { version: 1, title: '导入测试', aliases: ['导入测试'], permission, receipt_field: 'id' },
    requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['code', 'name'], properties: {
      code: { type: 'string', title: '编码' }, name: { type: 'string', title: '名称' },
    } } } } },
  } } } }
  let fail = true, lost = false, rejectedPermission = false
  let onWrite: (() => void) | undefined
  const fetcher = vi.fn<typeof fetch>(async (url, init) => {
    if ((typeof url === 'string' ? url : url instanceof URL ? url.href : url.url).endsWith('/openapi.json')) return Response.json(document)
    if (init?.method !== 'POST') throw new Error('Unexpected request')
    onWrite?.()
    const raw: unknown = JSON.parse(typeof init.body === 'string' ? init.body : '{}')
    if (lost) throw new TypeError('Connection lost')
    if (field(raw, 'code') === 'B' && fail) return Response.json({ message: '名称需要修正' }, { status: 422 })
    return Response.json({ code: 200, data: { id: field(raw, 'code') } })
  })
  vi.stubGlobal('fetch', fetcher)
  const forms = new BusinessForms(new WorkRecords('https://cloud.test'))
  const lease = { session: Session.create(SessionId('batch-chat')), identity: { tenant: 7, user: 8, canWrite: false },
    credential: { authorization: 'Bearer test', tenant: '7' }, verifiedAt: Date.now() }
  forms.bind(lease)
  const access = { read: vi.fn(async () => ({ userId: 8, tenantId: '7', roles: [], permissions: rejectedPermission ? [] : [permission] })) }
  const lookup = createSwaggerLookup('https://cloud.test', new AbortController().signal)
  const storage = new ImportStorage(root), runtime = new BatchImports(forms, lookup, 'https://cloud.test', access, storage)
  const opened = await runtime.open(lease, '导入测试')
  if (!('id' in opened)) throw new Error('Missing import target')
  const id = opened.id
  await runtime.file(lease, id, new TextEncoder().encode('编码,名称\nA,甲\nB,乙\nC,丙'), '原件.csv')
  const writes = () => fetcher.mock.calls.filter(call => call[1]?.method === 'POST')
  return { runtime, lease, id, storage, access, forms, lookup, writes, fetcher,
    allow: () => { fail = false }, lose: () => { lost = true }, deny: () => { rejectedPermission = true },
    onWrite: (callback: () => void) => { onWrite = callback } }
}

it('读取与映射不写后台，一次确认导入整批，成功行移出投影，失败修正后不重复发送成功行', async () => {
  const f = await setup(), failed = vi.fn(async () => {})
  expect(f.writes()).toHaveLength(0)
  const view = (await f.runtime.get(f.lease, f.id)).view
  await executeImport(f.runtime, f.lease, f.id, view.revision, failed)
  const first = await f.runtime.pending(f.lease)
  expect(first?.counts).toMatchObject({ success: 2, failed: 1 })
  expect(first?.rows).toHaveLength(1)
  expect(first?.rows[0]?.error).toBe('名称需要修正')
  const next = await f.runtime.update(f.lease, f.id, { action: 'edit', row_id: '0:3', content: { code: 'B', name: '已修正' }, revision: first?.revision })
  f.allow()
  await executeImport(f.runtime, f.lease, f.id, next.revision, failed)
  const done = await f.runtime.pending(f.lease)
  expect(done?.counts.success).toBe(3)
  expect(done?.rows).toEqual([])
  expect(done?.lastSuccess).toBe(1)
  expect(f.writes()).toHaveLength(4)
  expect(failed).toHaveBeenCalledOnce()
})

it('超时行持久化为待核实，重启和再次确认均不重复发送，其他账号不可读取', async () => {
  const f = await setup()
  f.lose()
  await executeImport(f.runtime, f.lease, f.id, (await f.runtime.get(f.lease, f.id)).view.revision, async () => {})
  const restored = new BatchImports(f.forms, f.lookup, 'https://cloud.test', f.access, f.storage)
  expect((await restored.pending(f.lease))?.counts).toMatchObject({ uncertain: 1, pending: 2 })
  // 第二轮仅允许尚未发送行；待核实行永远不重发。
  f.onWrite(() => { restored.cancel(f.id) })
  await executeImport(restored, f.lease, f.id, (await restored.get(f.lease, f.id)).view.revision, async () => {})
  expect(f.writes()).toHaveLength(2)
  expect(await f.storage.load('7:99')).toEqual([])
})

it('取消停止后续调度，已发成功行保留；旧修订和无权限确认不写数据', async () => {
  const f = await setup(), revision = (await f.runtime.get(f.lease, f.id)).view.revision
  await expect(executeImport(f.runtime, f.lease, f.id, revision - 1, async () => {})).rejects.toThrow('changed')
  expect(f.writes()).toHaveLength(0)
  f.onWrite(() => { f.runtime.cancel(f.id) })
  await executeImport(f.runtime, f.lease, f.id, revision, async () => {})
  expect(f.writes()).toHaveLength(1)
  expect((await f.runtime.pending(f.lease))?.counts).toMatchObject({ success: 1, pending: 2 })
  f.deny()
  await expect(executeImport(f.runtime, f.lease, f.id, (await f.runtime.get(f.lease, f.id)).view.revision, async () => {})).rejects.toThrow('access')
  expect(f.writes()).toHaveLength(1)
})

it('不能重选已有成功记录的源文件，暂存恢复不丢失败编辑副本', async () => {
  const f = await setup()
  await executeImport(f.runtime, f.lease, f.id, (await f.runtime.get(f.lease, f.id)).view.revision, async () => {})
  await expect(f.runtime.file(f.lease, f.id, new TextEncoder().encode('编码,名称\nD,丁'), '新文件.csv')).rejects.toThrow('locked')
  const view = await f.runtime.pending(f.lease)
  await f.runtime.update(f.lease, f.id, { action: 'edit', row_id: '0:3', content: { code: 'B', name: '保留的修改' }, revision: view?.revision })
  await f.runtime.dismiss(f.lease, f.id)
  expect(await f.runtime.pending(f.lease)).toBeNull()
  const next = new BatchImports(f.forms, f.lookup, 'https://cloud.test', f.access, f.storage)
  expect((await next.resume(f.lease, f.id)).rows[0]?.overrides.name).toBe('保留的修改')
})
