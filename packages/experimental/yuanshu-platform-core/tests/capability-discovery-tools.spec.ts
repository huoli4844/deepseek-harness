/** 检验按需工具的真实注册执行：摘要不带完整定义、详情分页和身份拒绝，不查询业务数据。 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { registerApiQueryTools } from '../src/api-catalog/tools.ts'
import { createSwaggerLookup } from '../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { registerMcpCatalogTools } from '../src/capability-catalog/mcp-tools.ts'

vi.mock('@deepseek-ai/dsh-tools', () => ({ defineTool: (value: unknown) => value }))
vi.mock('../src/plugins/yuanshu-equipment-intake/action-access.ts', () => ({ checkActionAccess: vi.fn(async () => 'permission_granted') }))
import { field } from '../src/business-forms/model.ts'
import { checkActionAccess } from '../src/plugins/yuanshu-equipment-intake/action-access.ts'
const cleanup: (() => void)[] = []
afterEach(() => { cleanup.splice(0).reverse().forEach((fn) =>{  fn() }); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks() })
function fixture() {
  const session = { id: 'session', header: { origin: 'user' } }
  const tools = new Map<string, { execute: (args: object, exec: object) => Promise<string> }>()
  const ctx = { tools: { register: (tool: { name: string; execute: (args: object, exec: object) => Promise<string> }) => {
    tools.set(tool.name, tool)
    return () => { tools.delete(tool.name) }
  } }, effect: (fn: () => unknown) => fn(), on: () => () => { },
  logger: { info: vi.fn(), warn: vi.fn() } }
  const lease = { session, identity: { user: 1, tenant: 2 }, credential: { authorization: 'Bearer secret', tenant: '2' } }
  const forms = { require: () => lease, browser: vi.fn(() => lease) }
  const exec = { agent: { id: 'session', session }, signal: new AbortController().signal }
  return { ctx, forms, exec, tools }
}
it('接口搜索只返回摘要，选定详情后才获得参数和响应；权限拒绝不返回定义', async () => {
  const { ctx, forms, exec, tools } = fixture()
  const doc = { paths: { '/api/v1/projects': { get: { summary: '项目', operationId: 'listProjects',
    parameters: [{ name: 'name', in: 'query', schema: { type: 'string' }, description: '项目名称' }],
    responses: { 200: { content: { 'application/json': { schema: { type: 'object' } } } } } } } } }
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(doc)))
  const lookup = createSwaggerLookup('https://service.test', exec.signal)
  registerApiQueryTools(ctx as never, forms as never, 'https://service.test', lookup)
  const search = await tools.get('yuanshu_api_search')!.execute({ query: '项目' }, exec)
  expect(search).not.toContain('项目名称')
  expect(search).not.toContain('\"params\"')
  const describe = await tools.get('yuanshu_api_describe')!.execute({ path: '/api/v1/projects' }, exec)
  expect(describe).toContain('项目名称')
  expect(describe).toContain('responses')
  expect(describe).not.toContain('Bearer secret')
  vi.mocked(checkActionAccess).mockResolvedValueOnce('permission_denied')
  await expect(tools.get('yuanshu_api_describe')!.execute({ path: '/api/v1/projects' }, exec)).rejects.toThrow('拒绝')
})
it('MCP 目录核对当前连接身份，不能通过本地缓存读取他人能力，卸载关闭连接', async () => {
  const { ctx, forms, exec, tools } = fixture()
  let user = 9
  const scope = { ...ctx,
    effect: (install: () => () => void) => { cleanup.push(install()) },
    mcpManager: { projectionReader: () => async () => ({ structuredContent: { data: { user_id: user, tenant_id: 2 } } }),
      refreshCatalog: vi.fn(async () => ['project_read']),
      catalogTools: vi.fn(() => [{ name: 'project_read', description: '读取项目', inputSchema: { type: 'object', properties: { project: { type: 'string' } } } }]) } }
  const context = { inject: (_names: string[], callback: (value: unknown) => void) => { callback(scope) } }
  // 独立临时用户目录，避免测试污染真实用户缓存。
  const directory = mkdtempSync(join(tmpdir(), 'yuanshu-mcp-catalog-'))
  cleanup.push(() => { rmSync(directory, { recursive: true, force: true }) })
  vi.stubEnv('DSH_HOME', directory)
  registerMcpCatalogTools(context as never, forms as never, 'server', 'https://service.test')
  await expect(tools.get('yuanshu_mcp_search')!.execute({ query: '项目' }, exec)).rejects.toThrow('身份')
  expect(scope.mcpManager.refreshCatalog).not.toHaveBeenCalled()
  user = 1
  const [search] = await Promise.all([
    tools.get('yuanshu_mcp_search')!.execute({ query: '项目' }, exec),
    tools.get('yuanshu_mcp_search')!.execute({ query: '项目' }, exec),
  ])
  expect(field(JSON.parse(search), 'hits')).toEqual([{ name: 'project_read', summary: '读取项目' }])
  expect(search).not.toContain('inputSchema')
  const definition = await tools.get('yuanshu_mcp_describe')!.execute({ query: 'project_read' }, exec)
  expect(definition).toContain('inputSchema')
  expect(scope.mcpManager.refreshCatalog).toHaveBeenCalledTimes(1)
  expect(definition).not.toContain('Bearer secret')
})
it('只有新八项分析入口不依赖旧菜单权限，其他接口继续拒绝未授权读取', async () => {
  const { ctx, forms, exec, tools } = fixture()
  const path = '/api/v1/apps/deepseek-harness/business-flows'
  const doc = { paths: Object.fromEntries([path, '/api/v1/other'].map(key => [key, { get: { summary: '流程', operationId: key,
    responses: { 200: { content: { 'application/json': { schema: { type: 'object' } } } } } } }])) }
  const request = vi.fn(async (url: RequestInfo | URL) => {
    const href = url instanceof URL ? url.href : typeof url === 'string' ? url : url.url
    return Response.json(href.endsWith('/openapi.json') ? doc : { code: 200, data: { items: [], total: 0 } })
  })
  vi.stubGlobal('fetch', request)
  vi.mocked(checkActionAccess).mockResolvedValue('permission_denied')
  const lookup = createSwaggerLookup('https://service.test', exec.signal)
  registerApiQueryTools(ctx as never, forms as never, 'https://service.test', lookup)
  await expect(tools.get('yuanshu_api_describe')!.execute({ path }, exec)).resolves.toContain('responses')
  await expect(tools.get('yuanshu_api_query')!.execute({ path }, exec)).resolves.toContain('total')
  await expect(tools.get('yuanshu_api_query')!.execute({ path: '/api/v1/other' }, exec)).rejects.toThrow('权限')
  vi.mocked(checkActionAccess).mockResolvedValue('permission_granted')
})
