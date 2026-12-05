/** 验证新模块带父参数新增能打开复核，只有人工提交后才写入绑定项目。 */
import { SessionId } from '@deepseek-ai/dsh-session'
import { createTestSession } from './session-fixture.ts'
import { afterEach, expect, it, vi } from 'vitest'
import { parseDynamicCreates } from '../src/plugins/yuanshu-equipment-intake/dynamic-catalog.ts'
import { createSwaggerLookup } from '../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { createDynamicRegistry } from '../src/plugins/yuanshu-equipment-intake/dynamic-registry.ts'
import { BusinessForms } from '../src/plugins/yuanshu-business-forms/index.ts'
import { WorkRecords } from '../src/plugins/yuanshu-work-records/index.ts'
const path = '/api/v1/new-module/projects/{code}/risks'
const post = { operationId: 'createRisk', summary: '创建项目风险', 'x-yuanshu-workbench-permission': 'risk.create',
  parameters: [{ in: 'path', name: 'code', required: true, schema: { type: 'string' } }],
  requestBody: { content: { 'application/json': { schema: { type: 'object', required: ['title'], properties: {
    title: { type: 'string', title: '风险标题' },
  } } } } }, responses: { 201: { content: { 'application/json': { schema: { type: 'object', required: ['id'],
    properties: { id: { type: 'integer' } } } } } } } }
afterEach(() => { vi.unstubAllGlobals() })
it('不要求专用新增登记标记，路径值显示在复核标题中，提交使用编码后的固定路径', async () => {
  const doc = { paths: { [path]: { post } } }, action = parseDynamicCreates(doc)[0]
  expect(action).toBeDefined()
  if (!action) throw new Error('Missing action')
  const request = vi.fn<typeof fetch>(async (url, init) => {
    const address = url instanceof URL ? url.href : typeof url === 'string' ? url : url.url
    if (address.endsWith('/openapi.json')) return Response.json(doc)
    expect(address).toBe('https://cloud.test/api/v1/new-module/projects/P-1/risks')
    expect(init?.method).toBe('POST')
    return Response.json({ data: { id: 31 } }, { status: 201 })
  })
  vi.stubGlobal('fetch', request)
  const forms = new BusinessForms(new WorkRecords('https://cloud.test')), session = createTestSession(SessionId('path-create'))
  const credential = { authorization: 'Bearer test', tenant: '7' }
  forms.bind({ session, identity: { tenant: 7, user: 8, canWrite: true }, credential, verifiedAt: Date.now() })
  const lifetime = new AbortController(), lookup = createSwaggerLookup('https://cloud.test', lifetime.signal)
  const registry = createDynamicRegistry(forms, lookup, 'https://cloud.test', lifetime.signal,
    { read: async () => ({ userId: 8, tenantId: '7', roles: [], permissions: ['risk.create'] }) })
  expect(() =>{  registry.open(session.id, action, { title: '事项' }) }).toThrow('Missing')
  registry.open(session.id, action, { title: '事项' }, { code: 'P-1' })
  const draft = registry.pending(session.id)
  expect(draft?.title).toContain('code=P-1')
  expect(request).not.toHaveBeenCalled()
  await expect(registry.submit(session.id, credential, { id: draft?.id, content: { title: '事项' } }, lifetime.signal))
    .resolves.toEqual({ receipt: '31' })
})
it('必须传入所有父参数定义，不能靠请求体伪装父项目，外部 URL 不收录', () => {
  expect(parseDynamicCreates({ paths: { [path]: { post: { ...post, parameters: [] } } } })).toEqual([])
  expect(parseDynamicCreates({ paths: { 'https://elsewhere.invalid/api/v1/risks': { post } } })).toEqual([])
})

it('字段本地引用和无冲突 allOf 自动解析，冲突合并不猜测字段定义', () => {
  const doc = { paths: { [path]: { post: { ...post,
    requestBody: { content: { 'application/json': { schema: { allOf: [{ $ref: '#/components/schemas/Base' },
      { type: 'object', properties: { extra: { $ref: '#/components/schemas/Extra' } } }] } } } },
  } } }, components: { schemas: { Base: { type: 'object', required: ['title'], properties: {
    title: { type: 'string', title: '标题' },
  } }, Extra: { type: 'string', title: '补充说明' } } } }
  const action = parseDynamicCreates(doc)[0]
  expect(action?.fields.map(def => def.key)).toEqual(['title', 'extra'])
  expect(action?.fields[0]?.required).toBe(true)
})
