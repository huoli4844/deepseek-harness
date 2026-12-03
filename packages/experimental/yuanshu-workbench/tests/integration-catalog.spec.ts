/** 验证目录列表与定义来自当前连接和在线契约缓存，且只读接口拒绝非法请求。 */
import { expect, it, vi } from 'vitest'
import { registerIntegrationCatalog } from '../src/integration-catalog.ts'

vi.mock('../src/employee.ts', () => ({ loadEmployee: async () => ({ userId: 1, tenantId: '2' }) }))

it('按当前 MCP 目录和 Swagger 契约分页展示完整定义', async () => {
  const routes = new Map<string, (req: unknown, res: unknown) => Promise<void>>()
  const doc = { paths: { '/api/v1/projects': { post: {
    operationId: 'createProject', summary: '创建项目', tags: ['project'],
    requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Project' } } } },
    responses: { 201: { description: '创建成功' } },
  } } }, components: { schemas: { Project: { type: 'object', properties: { name: { type: 'string' } } } } } }
  const scope = { effect: (register: () => unknown) => { register() },
    mcpManager: { projectionReader: () => async () => ({ structuredContent: { data: { user_id: 1, tenant_id: '2' } } }),
      catalogTools: vi.fn(() => [{ name: 'workbench_profile', description: '读取员工资料',
        inputSchema: { type: 'object', properties: {} } }]) },
    logger: { warn: vi.fn() },
    webServer: { register: (route: { path: string; handler: (req: unknown, res: unknown) => Promise<void> }) => {
      routes.set(route.path, route.handler)
    } } }
  const document = vi.fn(async () => doc)
  registerIntegrationCatalog(scope as never, 'employee', 'https://backend.test', () => ({ document }) as never)
  const invoke = async (path: string, query: string, method = 'GET') => {
    let status = 0, body = ''
    await routes.get(path)?.({ method, url: `${path}?${query}`, headers: {
      authorization: 'Bearer token', 'x-active-tenant': 'shaoshi',
    } }, { writeHead: (code: number) => { status = code }, end: (value: string) => { body = value } })
    return { status, payload: JSON.parse(body) as Record<string, unknown> }
  }
  const listPath = '/yuanshu-workbench/integration-status/catalog'
  const detailPath = '/yuanshu-workbench/integration-status/definition'
  const mcp = await invoke(listPath, 'target=knowledge&q=profile')
  expect(mcp.payload).toMatchObject({ total: 1, items: [{ name: 'workbench_profile' }] })
  const mcpDetail = await invoke(detailPath, 'target=knowledge&name=workbench_profile')
  expect(mcpDetail.payload).toMatchObject({ definition: { inputSchema: { type: 'object' } } })
  const api = await invoke(listPath, 'target=api&q=project')
  expect(api.payload).toMatchObject({ total: 1, items: [{ method: 'POST', path: '/api/v1/projects' }] })
  const detail = await invoke(detailPath, 'target=api&path=%2Fapi%2Fv1%2Fprojects&method=POST')
  expect(detail.payload).toMatchObject({ definition: { schemas: { Project: { type: 'object' } } } })
  expect((await invoke(detailPath, 'target=api&path=%2Fmissing&method=POST')).status).toBe(404)
  expect((await invoke(detailPath, 'target=api&path=%2Fapi%2Fv1%2Fprojects&method=POST', 'POST')).status).toBe(405)
  expect(document).toHaveBeenCalled()
})
