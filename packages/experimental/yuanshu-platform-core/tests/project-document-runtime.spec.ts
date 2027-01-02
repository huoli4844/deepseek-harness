import { createLiveSession, MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'
/** 使用真实 DOCX 和注入的后台传输验证人工流程、回执恢复与账号隔离。 */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { afterEach, expect, it, vi } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
import { ProjectDocumentSource } from '../src/plugins/yuanshu-project-document/source.ts'
import { ProjectDocuments } from '../src/plugins/yuanshu-project-document/runtime.ts'
import { DocumentStorage } from '../src/plugins/yuanshu-project-document/storage.ts'
import type { FormLease } from '../src/plugins/yuanshu-business-forms/index.ts'
import SessionService from '@deepseek-ai/dsh-session-store'
import { SessionId } from '@deepseek-ai/dsh-session'
import Skills from '@deepseek-ai/dsh-skill'
import { registerProjectDocumentSkill } from '../src/plugins/yuanshu-project-document/index.ts'

const roots: string[] = [], contexts: Context[] = []
afterEach(async () => {
  vi.restoreAllMocks()
  for (const ctx of contexts.splice(0)) await ctx.fiber.dispose()
  for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true })
})

async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'yuanshu-doc-')); roots.push(root)
  const ctx = new Context(); contexts.push(ctx)
  await ctx.use(MemorySessionDataService)
  await ctx.use(SessionService)
  const session = await createLiveSession(ctx, { id: SessionId('project-document-runtime') })
  const forms = new BusinessForms(new WorkRecords('https://enterprise.invalid'))
  const lease: FormLease = { session, credential: { authorization: 'Bearer test', tenant: '1' },
    identity: { tenant: 1, user: 2, canWrite: false }, verifiedAt: Date.now() }
  forms.bind(lease)
  vi.spyOn(forms, 'projects').mockResolvedValue([{ id: 1, code: 'P1', name: '甲项目' }])
  const bytes = zipSync({ '[Content_Types].xml': strToU8('<Types/>'),
    'word/document.xml': strToU8('<w:document><w:body><w:p><w:r><w:t>{{项目名称}}</w:t></w:r></w:p></w:body></w:document>') })
  let rejectIngest = false, uncertainUpload = false
  const transport = vi.fn<typeof fetch>(async (input) => {
    const path = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url).pathname
    if (path === '/api/v1/apps/deepseek-harness/knowledge-bases/documents/8') return Response.json({ data: { document: { id: 8, file_id: 9, original_name: '模板.docx' } } })
    if (path === '/api/v1/apps/deepseek-harness/files/9/preview') return new Response(new Uint8Array(bytes))
    if (path === '/api/v1/apps/deepseek-harness/knowledge-bases/collections') return Response.json({ data: { list: [{ id: 3, name: '项目资料' }], total: 1 } })
    if (path === '/api/v1/files/upload') {
      if (uncertainUpload) throw new TypeError('Connection lost')
      return Response.json({ code: 200, data: { id: 11 } })
    }
    if (path === '/api/v1/knowledge-bases/documents/ingest') return rejectIngest
      ? Response.json({ message: 'Rejected' }, { status: 422 }) : Response.json({ data: { document: { id: 12 } } })
    if (path === '/api/v1/apps/shaoshi/projects/P1') return Response.json({ data: { code: 'P1', name: '甲项目' } })
    throw new Error(`Unexpected request: ${path}`)
  })
  const source = new ProjectDocumentSource('https://enterprise.invalid', transport)
  const storage = new DocumentStorage(root)
  const access = { read: vi.fn(async () => ({ userId: 2, tenantId: '1', roles: [], permissions: [] })) }
  const runtime = new ProjectDocuments(forms, source, access, storage)
  const inspection = await runtime.inspect(lease, '8', 'P1', AbortSignal.timeout(10000))
  const draft = await runtime.open(lease, { document_id: '8', project_code: 'P1', template_hash: inspection.template.hash,
    values: { field_0: '甲项目' }, sources: { field_0: 'project' }, file_name: '项目文件.docx' }, AbortSignal.timeout(10000))
  return { runtime, lease, draft, transport, storage, forms, source, access, ctx,
    rejectIngest: () => { rejectIngest = true }, allowIngest: () => { rejectIngest = false },
    loseUpload: () => { uncertainUpload = true } }
}

it('准备草稿不调用写接口，人工生成和上传后才具有完整回执', async () => {
  const value = await setup(), signal = AbortSignal.timeout(10000)
  expect(value.transport.mock.calls.every(call => call[1]?.method !== 'POST')).toBe(true)
  const generated = await value.runtime.generate(value.lease, value.draft.id, { values: { field_0: '甲项目' }, file_name: '项目文件.docx' }, signal)
  expect(generated.stage).toBe('generated')
  expect((await value.runtime.bytes(value.lease, value.draft.id)).length).toBeGreaterThan(0)
  const uploaded = await value.runtime.upload(value.lease, value.draft.id, { collection: '3', directory: '项目成果' }, signal)
  expect(uploaded).toMatchObject({ stage: 'uploaded', fileId: '11', documentId: '12' })
  const writes = value.transport.mock.calls.filter(call => call[1]?.method === 'POST')
  expect(writes).toHaveLength(2)
  expect(writes[0]?.[1]?.headers).toBeInstanceOf(Headers)
})

it('归档明确失败保留文件回执，恢复重试不会重新上传文件', async () => {
  const value = await setup(), signal = AbortSignal.timeout(10000)
  await value.runtime.generate(value.lease, value.draft.id, { values: { field_0: '甲项目' }, file_name: '项目文件.docx' }, signal)
  value.rejectIngest()
  await expect(value.runtime.upload(value.lease, value.draft.id, { collection: '3', directory: '' }, signal)).rejects.toThrow()
  expect((await value.runtime.pending(value.lease)).job).toMatchObject({ stage: 'failed', fileId: '11' })
  value.allowIngest()
  await value.runtime.upload(value.lease, value.draft.id, { collection: '3', directory: '' }, signal)
  expect(value.transport.mock.calls.filter(call => typeof call[0] === 'string' && call[0].endsWith('/files/upload'))).toHaveLength(1)
  const restored = new ProjectDocuments(value.forms, value.source, value.access, value.storage)
  expect((await restored.get(value.lease, value.draft.id)).documentId).toBe('12')
})

it('上传结果不明确时落盘冻结，重启后禁止重复写入，另一个账号不能读取', async () => {
  const value = await setup(), signal = AbortSignal.timeout(10000)
  await value.runtime.generate(value.lease, value.draft.id, { values: { field_0: '甲项目' }, file_name: '项目文件.docx' }, signal)
  value.loseUpload()
  await expect(value.runtime.upload(value.lease, value.draft.id, { collection: '3', directory: '' }, signal)).rejects.toThrow('uncertain')
  const restored = new ProjectDocuments(value.forms, value.source, value.access, value.storage)
  expect((await restored.get(value.lease, value.draft.id)).stage).toBe('uncertain')
  await expect(restored.upload(value.lease, value.draft.id, { collection: '3', directory: '' }, signal)).rejects.toThrow('locked')
  expect(await value.storage.list('1:999')).toEqual([])
})

it('宿主实际发现和加载随包技能，技术绑定只在宿主注入', async () => {
  const value = await setup()
  await value.ctx.use(Skills)
  await value.ctx.use({ inject: ['skills'], apply(scope: Context) {
    registerProjectDocumentSkill(scope, join(import.meta.dirname, '../skills/yuanshu-project-document/SKILL.md'))
  } })
  const skill = await value.ctx.skills.get('yuanshu-project-document')
  expect(skill?.content).toContain('project_document_open')
  expect(skill?.content).toContain('A2UI')
  const raw = await readFile(join(import.meta.dirname, '../skills/yuanshu-project-document/SKILL.md'), 'utf8')
  expect(raw).not.toMatch(/https?:|\/api\/|project_document_/u)
})

it('缺少真实上传回执不能当作明确失败重试，必须冻结以避免重复文件', async () => {
  const value = await setup(), signal = AbortSignal.timeout(10000)
  await value.runtime.generate(value.lease, value.draft.id, { values: { field_0: '甲项目' }, file_name: '项目文件.docx' }, signal)
  value.transport.mockImplementationOnce(async () => Response.json({ data: { list: [{ id: 3, name: '项目资料' }], total: 1 } }))
  value.transport.mockImplementationOnce(async () => Response.json({ code: 200, data: {} }))
  await expect(value.runtime.upload(value.lease, value.draft.id, { collection: '3', directory: '' }, signal)).rejects.toThrow('uncertain')
  expect((await value.runtime.get(value.lease, value.draft.id)).stage).toBe('uncertain')
})

it('人工暂存保留修改，恢复表单不丢输入，权限无法核实时不生成或上传', async () => {
  const value = await setup(), signal = AbortSignal.timeout(10000)
  await value.runtime.dismiss(value.lease, value.draft.id, { values: { field_0: '本人修改的项目名' }, file_name: '修改后的文件.docx' })
  expect((await value.runtime.pending(value.lease)).job).toBeNull()
  const restored = new ProjectDocuments(value.forms, value.source, value.access, value.storage)
  expect(await restored.resume(value.lease, value.draft.id)).toMatchObject({ values: { field_0: '本人修改的项目名' }, fileName: '修改后的文件.docx' })
  const denied = new ProjectDocuments(value.forms, value.source, undefined, value.storage)
  await expect(denied.generate(value.lease, value.draft.id, { values: { field_0: '甲项目' }, file_name: '项目文件.docx' }, signal)).rejects.toThrow('access')
  expect(value.transport.mock.calls.filter(call => call[1]?.method === 'POST')).toHaveLength(0)
})
