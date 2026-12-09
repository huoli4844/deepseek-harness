/** 图谱关联原业务查询回归：正式节点、目录、权限与参数共同约束只读证据，不执行写入。 */
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { FlowEvidenceSource, evidenceParams } from '../src/plugins/yuanshu-business-flow-guide/evidence-source.ts'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
import { createSwaggerLookup } from '../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { createTestSession } from './session-fixture.ts'
const path = '/api/v1/apps/shaoshi/inspections/{id}', signal = new AbortController().signal
function fixture() {
  const body = { code: 200, data: { id: 42, conclusion: 'accepted', inspected_qty: '10.00' } }
  const request = vi.fn<typeof fetch>(async (url) => {
    const href = url instanceof URL ? url.href : typeof url === 'string' ? url : url.url
    return href.endsWith('/openapi.json') ? Response.json({ paths: {
      [path]: { get: { operationId: 'readInspection', summary: '读取检验结果', 'x-yuanshu-workbench-permission': 'inspection:read',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { '200': { content: { 'application/json': { schema: { type: 'object' } } } } } } },
    } }) : Response.json(body)
  })
  vi.stubGlobal('fetch', request)
  const forms = new BusinessForms(new WorkRecords('https://cloud.test'))
  const session = createTestSession(SessionId('flow-evidence'))
  forms.bind({ session, identity: { user: 8, tenant: 7, canWrite: true }, verifiedAt: Date.now(),
    credential: { authorization: 'Bearer secret-test', tenant: '7' } })
  const read = vi.fn(async () => ({ userId: 8, tenantId: '7', permissions: ['inspection:read'], roles: [] }))
  const source = new FlowEvidenceSource(forms, 'https://cloud.test', createSwaggerLookup('https://cloud.test', signal), { read } as never, request)
  const node = { capabilities: [{ method: 'GET', path, readOnly: true },
    { method: 'POST', path: '/api/v1/apps/shaoshi/inspections', readOnly: false }] }
  return { source, forms, lease: forms.require(session.id), request, read, node, body }
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
it('从节点关联能力发现准确查询参数与权限，原业务结果带依据且不伪造资格', async () => {
  const f = fixture()
  expect(await f.source.options(f.lease, f.node)).toEqual([expect.objectContaining({
    path, permission_state: 'permission_granted', params: [expect.objectContaining({ name: 'id', required: true })],
  })])
  const result = await f.source.query(f.lease, f.node, path, { id: 42 }, signal)
  expect(JSON.parse(result.evidence_json)).toMatchObject({ id: 42, conclusion: 'accepted' })
  expect(result.source).toMatchObject({ operation_id: 'readInspection', params: { id: '42' } })
  expect(Date.parse(result.source.checked_at)).not.toBeNaN()
  expect(JSON.stringify(result)).not.toContain('secret-test')
  expect(result).not.toHaveProperty('eligibility')
  expect(f.request.mock.calls.at(-1)?.[1]?.method).toBe('GET')
})
it('没有节点绑定、任意地址和写能力均拒绝，不会发出业务请求', async () => {
  const f = fixture()
  for (const candidate of ['https://other.invalid/data', '/api/v1/apps/shaoshi/inspections', '/api/v1/private']) {
    await expect(f.source.query(f.lease, f.node, candidate, {}, signal)).rejects.toThrow('不属于')
  }
  expect(f.request).not.toHaveBeenCalled()
})
it('权限撤销、目录缺失和非正式参数不执行原业务查询', async () => {
  const f = fixture()
  f.read.mockResolvedValueOnce({ userId: 8, tenantId: '7', permissions: [], roles: [] })
  await expect(f.source.query(f.lease, f.node, path, { id: 42 }, signal)).rejects.toThrow('权限')
  await expect(f.source.query(f.lease, f.node, path, { id: 42, authorization: 'x' }, signal)).rejects.toThrow('没有参数')
  await expect(f.source.query(f.lease, f.node, path, {}, signal)).rejects.toThrow('缺少必填')
  expect(f.request.mock.calls).toHaveLength(1)
})
it('业务错误和返回期间账号变化均不当作查询成功', async () => {
  const f = fixture(); f.body.code = 422
  await expect(f.source.query(f.lease, f.node, path, { id: 42 }, signal)).rejects.toThrow('查询失败')
  f.body.code = 200
  const browser = vi.spyOn(f.forms, 'browser')
  browser.mockImplementationOnce(() => f.lease).mockImplementationOnce(() => f.lease)
    .mockImplementationOnce(() => { throw new Error('账号切换') })
  await expect(f.source.query(f.lease, f.node, path, { id: 42 }, signal)).rejects.toThrow('账号切换')
})
it('请求只允许可序列化标量，拒绝复杂参数，不能把对象偷偷转为字符串', () => {
  expect(evidenceParams({ id: 42, enabled: false })).toEqual({ id: '42', enabled: 'false' })
  expect(() => evidenceParams({ id: {} })).toThrow('仅支持')
  expect(() => evidenceParams({ id: 'x\n' })).toThrow('格式无效')
})
