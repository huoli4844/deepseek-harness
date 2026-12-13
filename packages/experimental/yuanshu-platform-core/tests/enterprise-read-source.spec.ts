/** 企业只读源隔离测试：无旧菜单权限亦可分析，租户由绑定传递，分页和业务错误明确失败。 */
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
import { createSwaggerLookup } from '../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { EnterpriseReadSource } from '../src/plugins/yuanshu-enterprise-read/source.ts'
import { ENTERPRISE_BASE, ENTERPRISE_QUERY } from '../src/business-forms/enterprise-read-policy.ts'
import { createTestSession } from './session-fixture.ts'
const signal = new AbortController().signal
function fixture() {
  const paths = { [ENTERPRISE_BASE + '/business-data/tables/{table}']: { get: { operationId: 'describe',
    parameters: [{ name: 'table', in: 'path', required: true, schema: { type: 'string' } }],
    responses: { '200': { content: { 'application/json': { schema: { type: 'object' } } } } } } },
  [ENTERPRISE_QUERY]: { post: { operationId: 'query', 'x-a2ui': { action: 'create' } } } }
  let result = { code: 200, data: { mode: 'enterprise_global_read', table: 'orders', rows: [{ id: 1 }],
    returned_rows: 1, has_more: true, next_offset: 1, offset: 0, limit: 200 } }
  const request = vi.fn<typeof fetch>(async (url, init) => {
    const href = url instanceof URL ? url.href : typeof url === 'string' ? url : url.url
    if (href.endsWith('/openapi.json')) return Response.json({ paths })
    if (init?.method === 'GET') return Response.json({ code: 200, data: { mode: 'enterprise_global_read',
      schema: { name: 'orders', columns: [{ name: 'id', primary_key: true }, { name: 'deleted_at' }] } } })
    return Response.json(result)
  })
  vi.stubGlobal('fetch', request)
  const forms = new BusinessForms(new WorkRecords('https://cloud.test'))
  const session = createTestSession(SessionId('enterprise'))
  forms.bind({ session, identity: { user: 8, tenant: 7, canWrite: false }, verifiedAt: Date.now(),
    credential: { authorization: 'Bearer test-only', tenant: '7' } })
  const source = new EnterpriseReadSource(forms, 'https://cloud.test', createSwaggerLookup('https://cloud.test', signal), request)
  return { forms, lease: forms.require(session.id), source, request, paths,
    respond: (change: Partial<typeof result['data']>, code = 200) => { result = { code, data: { ...result.data, ...change } } } }
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
it('仅正式查询路径发送POST，读取前查实时字段，不需要原菜单权限或canWrite', async () => {
  const f = fixture()
  const value = await f.source.query(f.lease, { table: 'orders', columns: ['id'] }, signal)
  expect(value.data).toMatchObject({ has_more: true, next_offset: 1 })
  const [url, init] = f.request.mock.calls.at(-1) ?? []
  expect(url).toEqual(new URL(ENTERPRISE_QUERY, 'https://cloud.test'))
  expect(init?.method).toBe('POST')
  expect(init?.headers).toMatchObject({ 'X-Active-Tenant': '7' })
  expect(init?.body).toBe(JSON.stringify({ table: 'orders', columns: ['id'], limit: 200, offset: 0 }))
})
it('禁止覆盖身份与任意接口，字段缺失时不会发出POST', async () => {
  const f = fixture()
  await expect(f.source.read(f.lease, ENTERPRISE_BASE + '/daily-reports', {}, signal)).rejects.toThrow('不属于')
  await expect(f.source.query(f.lease, { table: 'orders', schema: 'other' }, signal)).rejects.toThrow()
  await expect(f.source.query(f.lease, { table: 'orders', columns: ['not_real'] }, signal)).rejects.toThrow('实时结构')
  expect(f.request.mock.calls.every(call => call[1]?.method !== 'POST')).toBe(true)
})
it('重复或停滞页、业务错误和协议缺失明确失败，不交付伪完整结果', async () => {
  const f = fixture()
  f.respond({ next_offset: 0 })
  await expect(f.source.query(f.lease, { table: 'orders' }, signal)).rejects.toThrow('分页')
  f.respond({ next_offset: 1 }, 403)
  await expect(f.source.query(f.lease, { table: 'orders' }, signal)).rejects.toThrow('未回退')
  f.respond({ mode: 'legacy' })
  await expect(f.source.query(f.lease, { table: 'orders' }, signal)).rejects.toThrow('协议')
})
it('租约失效在发送前阻止读取，不以旧缓存越过身份边界', async () => {
  const f = fixture(); f.forms.dispose()
  await expect(f.source.query(f.lease, { table: 'orders' }, signal)).rejects.toThrow()
  expect(f.request.mock.calls.every(call => call[1]?.method !== 'POST')).toBe(true)
})
