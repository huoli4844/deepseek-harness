/** 带父项目的 PATCH/DELETE 必须绑定完整路径，复核与提交都核验相同项目的记录。 */
import { SessionId } from '@deepseek-ai/dsh-session'
import { createTestSession } from './session-fixture.ts'
import { afterEach, expect, it, vi } from 'vitest'
import { createRecordChangeRegistry } from '../src/plugins/yuanshu-equipment-intake/record-change-registry.ts'
import { createSwaggerLookup } from '../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
const list = '/api/v1/new-module/projects/{code}/risks', detail = `${list}/{id}`
const pathParams = [{ name: 'code', in: 'path', required: true, schema: { type: 'string' } }]
const params = [...pathParams, { name: 'id', in: 'path', required: true, schema: { type: 'string' } }]
const permission = 'risks.manage'
const doc = { paths: {
  [list]: { get: { operationId: 'listRisks', parameters: pathParams, 'x-yuanshu-workbench-permission': permission } },
  [detail]: {
    patch: { operationId: 'patchRisk', summary: '修改风险', parameters: params, 'x-yuanshu-workbench-permission': permission,
      'x-a2ui': { render: 'form', action: 'update' }, requestBody: { content: { 'application/json': { schema: { type: 'object',
        properties: { title: { type: 'string', title: '风险标题' } } } } } } },
    delete: { operationId: 'deleteRisk', summary: '删除风险', parameters: params, 'x-yuanshu-workbench-permission': permission,
      'x-a2ui': { render: 'confirm', action: 'delete' } },
  },
} }
afterEach(() => { vi.unstubAllGlobals() })
it('字符串 ID 与父项目可用于 PATCH/DELETE，缺少父项目不能查询或写入，204 是正式成功', async () => {
  const fetcher = vi.fn<typeof fetch>(async (input, init) => {
    const url = input instanceof URL ? input.href : typeof input === 'string' ? input : input.url
    if (url.endsWith('/openapi.json')) return Response.json(doc)
    if (init?.method === 'GET') {
      expect(url).toContain('/new-module/projects/P-1/risks?page=')
      return Response.json({ data: { items: [{ id: 'risk-a', title: '原风险' }], total: 1 } })
    }
    expect(url).toBe('https://cloud.test/api/v1/new-module/projects/P-1/risks/risk-a')
    return new Response(null, { status: 204 })
  })
  vi.stubGlobal('fetch', fetcher)
  const forms = new BusinessForms(new WorkRecords('https://cloud.test')), session = createTestSession(SessionId('path-change'))
  const credential = { authorization: 'Bearer test', tenant: '7' }
  forms.bind({ session, identity: { tenant: 7, user: 8, canWrite: true }, credential, verifiedAt: Date.now() })
  const signal = new AbortController().signal
  const registry = createRecordChangeRegistry(forms, createSwaggerLookup('https://cloud.test', signal), 'https://cloud.test',
    { read: async () => ({ userId: 8, tenantId: '7', roles: [], permissions: [permission] }) })
  await expect(registry.open(session.id, 'patchRisk', 'risk-a', { title: '新风险' }, signal)).rejects.toThrow('Missing')
  const draft = await registry.open(session.id, 'patchRisk', 'risk-a', { title: '新风险' }, signal, { code: 'P-1' })
  expect(draft.target).toContain('code=P-1')
  expect(fetcher.mock.calls.filter(call => call[1]?.method === 'PATCH')).toHaveLength(0)
  await expect(registry.submit(session.id, credential, { id: draft.id, content: { title: '新风险' } }, signal))
    .resolves.toEqual({ completed: true })
  expect(fetcher.mock.calls.filter(call => call[1]?.method === 'PATCH')).toHaveLength(1)
  registry.dismiss(session.id, draft.id)
  const deletion = await registry.open(session.id, 'deleteRisk', 'risk-a', {}, signal, { code: 'P-1' })
  await expect(registry.submit(session.id, credential, { id: deletion.id }, signal)).resolves.toEqual({ completed: true })
})
