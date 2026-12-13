/** 流程只读源验证：使用真实目录解析及租约校验，网络由隔离样本注入，不写云端数据。 */
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { FlowGuideSource } from '../src/plugins/yuanshu-business-flow-guide/source.ts'
import { createSwaggerLookup } from '../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
import { createTestSession } from './session-fixture.ts'
function href(value: RequestInfo | URL | undefined): string {
  return value instanceof URL ? value.href : typeof value === 'string' ? value : value?.url ?? ''
}
const base = '/api/v1/apps/deepseek-harness/business-flows'
const signal = new AbortController().signal
function fixture() {
  const body = { observation: 'observed', revision: 1, completion: 'unknown', records: [{ id: 42 }], nextSteps: [{ target: 'inspection' }] }
  const request = vi.fn<typeof fetch>(async (url) => {
    const address = href(url)
    if (address.endsWith('/openapi.json')) return Response.json({ paths: {
      [base + '/{key}/context']: { get: { operationId: 'context', summary: '流程', 'x-yuanshu-workbench-permission': 'flow:read',
        responses: { '200': { content: { 'application/json': { schema: { type: 'object' } } } } },
        parameters: [{ name: 'key', in: 'path', required: true, schema: { type: 'string' } },
          ...['document_type', 'document_id', 'depth'].map(name => ({ name, in: 'query', schema: { type: 'string' } }))] } },
    } })
    return Response.json({ code: 200, data: body })
  })
  vi.stubGlobal('fetch', request)
  const forms = new BusinessForms(new WorkRecords('https://cloud.test'))
  const session = createTestSession(SessionId('flow-guide'))
  forms.bind({ session, identity: { user: 8, tenant: 7, canWrite: true }, verifiedAt: Date.now(),
    credential: { authorization: 'Bearer test', tenant: '7' } })
  const read = vi.fn(async () => ({ userId: 8, tenantId: '7', permissions: ['flow:read'], roles: [] }))
  const source = new FlowGuideSource(forms, 'https://cloud.test', createSwaggerLookup('https://cloud.test', signal), { read } as never, request)
  return { forms, source, request, read, body, lease: forms.require(session.id) }
}
afterEach(() => { vi.unstubAllGlobals() })
it('自动读取成功单据只发送GET，使用节点表绑定与回执主键，并保持后续资格未知', async () => {
  const f = fixture()
  const event = { id: 'e', session: f.lease.session.id, method: 'POST', path: '/api/v1/apps/shaoshi/arrivals',
    title: '到货', recordId: '42', receiptField: 'id', pathParams: {} }
  const result = await f.source.afterSuccess(f.lease, event, signal, { flowKey: 'procurement', nodeKey: 'arrival', tables: ['qwh_arrivals'] })
  expect(result).toMatchObject({ state: 'observed', recordId: '42', candidates: [expect.objectContaining({ eligibility: 'unknown' })] })
  const [, init] = f.request.mock.calls.at(-1) ?? []
  expect(href(f.request.mock.calls.at(-1)?.[0])).toContain('document_id=42')
  expect(init?.method).toBe('GET')
  expect(init?.headers).toMatchObject({ 'X-Active-Tenant': '7' })
})
it('企业分析无需旧菜单权限，非主键回执仍不能假装定位单据', async () => {
  const f = fixture(); f.read.mockResolvedValue({ userId: 8, tenantId: '7', permissions: [], roles: [] })
  await expect(f.source.context(f.lease, 'procurement', { document_type: 'x', document_id: '42' }, signal))
    .resolves.toMatchObject({ state: 'observed' })
  expect(f.read).not.toHaveBeenCalled()
  const event = { id: 'e', session: f.lease.session.id, method: 'POST', path: '/api/v1/apps/shaoshi/arrivals',
    title: '到货', recordId: '42', receiptField: 'code', pathParams: {} }
  expect(await f.source.afterSuccess(f.lease, event, signal, { flowKey: 'procurement', nodeKey: 'arrival', tables: ['qwh_arrivals'] }))
    .toMatchObject({ state: 'unknown' })
})
it('返回期间租约发生变化时丢弃读取结果', async () => {
  const f = fixture(); const browser = vi.spyOn(f.forms, 'browser')
  browser.mockImplementationOnce(() => f.lease).mockImplementationOnce(() => { throw new Error('账号切换') })
  await expect(f.source.context(f.lease, 'procurement', { document_type: 'x', document_id: '42' }, signal)).rejects.toThrow('账号切换')
})
it('多流程匹配不擅自挑选，多表回执仅提供标准流程建议而不猜测单据状态', async () => {
  const f = fixture()
  const event = { id: 'e', session: f.lease.session.id, method: 'POST', path: '/api/v1/apps/shaoshi/arrivals',
    title: '到货', recordId: '42', receiptField: 'id', pathParams: {} }
  vi.spyOn(f.source, 'discover').mockResolvedValue([
    { flowKey: 'procurement', nodeKey: 'arrival', tables: ['a'] }, { flowKey: 'quality', nodeKey: 'arrival', tables: ['a'] },
  ])
  expect(await f.source.afterSuccess(f.lease, event, signal)).toMatchObject({ state: 'ambiguous' })
  const result = await f.source.afterSuccess(f.lease, event, signal, { flowKey: 'procurement', nodeKey: 'arrival', tables: ['a', 'b'],
    suggestions: [{ action: '检验', target: 'inspection', condition: '需要检验' }] })
  expect(result).toMatchObject({ state: 'unknown', candidates: [expect.objectContaining({ action: '检验', eligibility: 'unknown' })] })
  expect(f.request).not.toHaveBeenCalled()
})
it('单据上下文与已读取节点版本不一致时不交付跨版本结论', async () => {
  const f = fixture()
  const event = { id: 'e', session: f.lease.session.id, method: 'POST', path: '/api/v1/apps/shaoshi/arrivals',
    title: '到货', recordId: '42', receiptField: 'id', pathParams: {} }
  await expect(f.source.afterSuccess(f.lease, event, signal,
    { flowKey: 'procurement', nodeKey: 'arrival', tables: ['qwh_arrivals'], revision: 2 })).rejects.toThrow('版本发生变化')
})
