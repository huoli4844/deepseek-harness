/** 验证对话只打开人工界面，用户确认后宿主才执行单条编辑或删除。 */
import { onBusinessSuccess } from '../src/plugins/yuanshu-business-flow-guide/success-events.ts'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { createTestSession } from './session-fixture.ts'
import { createSwaggerLookup } from '../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { createRecordChangeRegistry } from '../src/plugins/yuanshu-equipment-intake/record-change-registry.ts'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'

const api = 'https://cloud.test'
const listPath = '/api/v1/apps/shaoshi/customers'
const detailPath = `${listPath}/{id}`
const credential = { authorization: 'Bearer test-only', tenant: '7' }
const signal = new AbortController().signal
const permissions = ['customers:list', 'customers:update', 'customers:delete']
const bodySchema = { type: 'object', required: ['code', 'name'], properties: {
  code: { type: 'string', title: '编码' }, name: { type: 'string', title: '名称' },
} }
const catalog = { paths: {
  [listPath]: { get: { operationId: 'listCustomers', summary: '客户列表', 'x-yuanshu-workbench-permission': 'customers:list' } },
  [detailPath]: {
    put: { operationId: 'updateCustomer', summary: '更新客户 / Update Customer',
      'x-yuanshu-workbench-permission': 'customers:update',
      'x-a2ui': { render: 'form', action: 'update' },
      requestBody: { content: { 'application/json': { schema: bodySchema } } } },
    delete: { operationId: 'deleteCustomer', summary: '删除客户 / Delete Customer',
      'x-yuanshu-workbench-permission': 'customers:delete',
      'x-a2ui': { render: 'confirm', action: 'delete' } },
  },
} }

function fixture() {
  let current = { id: 41, code: 'C-41', name: '原客户' }
  const request = vi.fn<typeof fetch>(async (url, init) => {
    const href = url instanceof URL ? url.href : typeof url === 'string' ? url : url.url
    if (href === `${api}/openapi.json`) return Response.json(catalog)
    if (href.startsWith(`${api}${listPath}?`) && init?.method === 'GET') {
      return Response.json({ code: 200, data: { items: [current], total: 1 } })
    }
    if (href === `${api}${listPath}/41` && init?.method === 'PUT') {
      if (typeof init.body !== 'string') throw new Error('预期 JSON 请求体')
      const values: unknown = JSON.parse(init.body)
      if (typeof values !== 'object' || values === null) throw new Error('预期对象请求体')
      const name: unknown = Reflect.get(values, 'name')
      const code: unknown = Reflect.get(values, 'code')
      if (typeof name !== 'string' || typeof code !== 'string') throw new Error('预期客户字段')
      current = { ...current, name, code }
      return Response.json({ code: 200, data: { id: 41 } })
    }
    if (href === `${api}${listPath}/41` && init?.method === 'DELETE') {
      return Response.json({ code: 200, data: null })
    }
    throw new Error(`未预期的请求：${href}`)
  })
  vi.stubGlobal('fetch', request)
  const lookup = createSwaggerLookup(api, signal)
  const forms = new BusinessForms(new WorkRecords(api))
  const session = createTestSession(SessionId('record-change-review'))
  forms.bind({ session, identity: { user: 8, tenant: 7, canWrite: true }, credential, verifiedAt: Date.now() })
  const read = vi.fn(async () => ({ userId: 8, tenantId: '7', roles: [], permissions }))
  const registry = createRecordChangeRegistry(forms, lookup, api, { read })
  const writes = () => request.mock.calls.filter(call => ['PUT', 'DELETE'].includes(call[1]?.method ?? ''))
  return { registry, forms, session: session.id, request, writes, read,
    changeRecord() { current = { ...current, name: '外部修改' } } }
}

afterEach(() => { vi.unstubAllGlobals() })

it('删除只生成确认草稿，取消不写入，点击确认后只发送一次 DELETE', async () => {
  const f = fixture()
  const notified = vi.fn(); onBusinessSuccess(f.forms, notified)
  const first = await f.registry.open(f.session, 'deleteCustomer', 41, {}, signal)
  expect(first).toMatchObject({ kind: 'delete', target: '原客户 · C-41 · ID 41' })
  expect(first).not.toHaveProperty('path')
  expect(f.writes()).toHaveLength(0)
  f.registry.dismiss(f.session, first.id)
  expect(f.writes()).toHaveLength(0)
  const draft = await f.registry.open(f.session, 'deleteCustomer', 41, {}, signal)
  await expect(f.registry.submit(f.session, credential, { id: draft.id }, signal)).resolves.toEqual({ completed: true })
  await expect(f.registry.submit(f.session, credential, { id: draft.id }, signal)).resolves.toEqual({ completed: true })
  expect(f.writes()).toHaveLength(1)
  expect(f.writes()[0]?.[1]?.method).toBe('DELETE')
  expect(notified).not.toHaveBeenCalled()
})

it('编辑预填旧值，人工提交有效变更后才发送 PUT', async () => {
  const f = fixture()
  const notified = vi.fn(); onBusinessSuccess(f.forms, notified)
  const draft = await f.registry.open(f.session, 'updateCustomer', 41, { name: '新客户' }, signal)
  expect(draft.original).toEqual({ code: 'C-41', name: '原客户' })
  expect(draft.content).toEqual({ code: 'C-41', name: '新客户' })
  expect(f.writes()).toHaveLength(0)
  await expect(f.registry.submit(f.session, credential, { id: draft.id, content: draft.original }, signal))
    .rejects.toMatchObject({ status: 400 })
  await expect(f.registry.submit(f.session, credential, { id: draft.id, content: draft.content }, signal))
    .resolves.toEqual({ completed: true })
  expect(f.writes()).toHaveLength(1)
  expect(f.writes()[0]?.[1]?.body).toBe(JSON.stringify({ code: 'C-41', name: '新客户' }))
  expect(notified).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ method: 'PUT', recordId: '41' }))
})

it('权限撤回或记录被外部修改时拒绝写入', async () => {
  const f = fixture()
  const draft = await f.registry.open(f.session, 'deleteCustomer', 41, {}, signal)
  f.read.mockResolvedValueOnce({ userId: 8, tenantId: '7', roles: [], permissions: [] })
  await expect(f.registry.submit(f.session, credential, { id: draft.id }, signal)).rejects.toMatchObject({ status: 403 })
  f.changeRecord()
  await expect(f.registry.submit(f.session, credential, { id: draft.id }, signal)).rejects.toMatchObject({ status: 412 })
  expect(f.writes()).toHaveLength(0)
})

it('清单只有一个目标时生成单条确认草稿，回执可重复读取', async () => {
  const f = fixture()
  await expect(f.registry.open(f.session, 'deleteCustomer', ['41', '42'], {}, signal)).rejects.toMatchObject({ status: 404 })
  await f.registry.open(f.session, 'deleteCustomer', ['41'], {}, signal)
  const group = f.registry.pending(f.session)
  expect(group?.rows).toBeUndefined()
  const row = group
  expect(row?.target).toContain('C-41')
  expect(f.writes()).toHaveLength(0)
  await f.registry.submit(f.session, credential, { id: row?.id }, signal)
  await f.registry.submit(f.session, credential, { id: row?.id }, signal)
  expect(f.registry.pending(f.session)?.completed).toBe(true)
  expect(f.writes()).toHaveLength(1)
})

it('项目清单先逐项预览，阻止项不能提交，人工确认只使用对应项目的预览凭证', async () => {
  const f = fixture()
  const project = '/api/v1/apps/shaoshi/projects/{code}'
  const action = { ...catalog.paths[detailPath]?.delete, operationId: 'deleteProject', summary: '删除项目',
    'x-yuanshu-workbench-permission': 'customers:delete', 'x-a2ui': { render: 'confirm', action: 'delete' },
    parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string' } }] }
  f.request.mockImplementation(async (url, init) => {
    const path = url instanceof URL ? url.href : typeof url === 'string' ? url : url.url
    if (path.endsWith('/openapi.json')) return Response.json({ paths: { [project]: { delete: action },
      [project + '/delete-preview']: { get: { operationId: 'previewProject', summary: '影响范围', 'x-yuanshu-workbench-permission': 'customers:list' } } } })
    if (path.endsWith('/delete-preview') && init?.method === 'GET') {
      const code = path.split('/').at(-2) ?? ''
      return Response.json({ code: 200, data: { project_code: code, project_name: '项目', token: 'proof-' + code,
        blocked: code === 'B', items: [], retained_resources: ['保留主数据'], total: 0 } })
    }
    if (path.endsWith('/projects/A') && init?.method === 'DELETE' && init.body === '{"preview_token":"proof-A"}') return Response.json({ code: 200 })
    throw new Error('请求未匹配')
  })
  const codes = ['A', 'B', ...Array.from({ length: 138 }, (_, index) => 'TEST-' + String(index))]
  await f.registry.open(f.session, 'deleteProject', codes, {}, signal)
  const review = f.registry.pending(f.session)
  expect(review?.rows?.map(row => row.projectCode)).toEqual(codes)
  expect(JSON.stringify(review)).not.toContain('proof-')
  expect(review?.rows?.[1]?.blocked).toBe(true)
  await expect(f.registry.submit(f.session, credential, { id: review?.rows?.[1]?.id }, signal)).rejects.toMatchObject({ status: 409 })
  expect(f.writes()).toHaveLength(0)
  await expect(f.registry.submit(f.session, credential, { id: review?.rows?.[0]?.id }, signal)).resolves.toEqual({ completed: true })
  expect(f.writes()).toHaveLength(1)
})
