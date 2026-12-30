/** 定时连接探测路由：验证每次请求主动检查 MCP 目录与后台 HTTP。 */
import { afterEach, expect, it, vi } from 'vitest'
import { registerIntegrationStatus } from '../src/integration-status.ts'

afterEach(() => { vi.unstubAllGlobals() })

it('主动探测每次刷新知识库目录，并请求后台接口服务', async () => {
  const routes = new Map<string, (req: unknown, res: unknown) => Promise<void>>()
  const refreshCatalog = vi.fn(async () => ['workbench_profile', 'tool-b'])
  const fetchMock = vi.fn(async () => Response.json({ paths: { '/api/a': { get: {} } } }))
  vi.stubGlobal('fetch', fetchMock)
  const scope = {
    effect: (register: () => unknown) => { register() },
    inject: () => {},
    logger: { info: vi.fn(), warn: vi.fn() },
    mcpManager: {
      list: () => [{ name: 'employee', status: { state: 'connected', toolCount: 2 } }],
      refreshCatalog,
      catalogTools: () => [{ name: 'workbench_profile' }],
      restart: vi.fn(),
    },
    webServer: { register: (route: { path: string; handler: (req: unknown, res: unknown) => Promise<void> }) => {
      routes.set(route.path, route.handler)
    } },
  }
  const refreshSwagger = vi.fn(async () => ({ operations: 7, paths: 4 }))
  registerIntegrationStatus(scope as never, { api: 'https://backend.test', server: 'employee', refreshCatalog: refreshSwagger })
  const probe = routes.get('/yuanshu-workbench/integration-status/probe')
  if (!probe) throw new Error('missing probe route')
  const invoke = async () => {
    let status = 0
    let body = ''
    await probe({ method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } }, {
      writeHead: (code: number) => { status = code },
      end: (value: string) => { body = value },
    })
    return { status, snapshot: JSON.parse(body) as { knowledge: { connected: boolean; tools: number }; api: { connected: boolean } } }
  }
  const first = await invoke()
  const second = await invoke()
  expect(first.status).toBe(200)
  expect(first.snapshot.knowledge).toMatchObject({ connected: true, tools: 2 })
  expect(first.snapshot.api.connected).toBe(true)
  expect(second.status).toBe(200)
  expect(refreshCatalog).toHaveBeenCalledTimes(2)
  expect(fetchMock).toHaveBeenCalledTimes(2)
  const sync = routes.get('/yuanshu-workbench/integration-status/sync')
  if (!sync) throw new Error('missing sync route')
  for (const target of ['api', 'knowledge']) {
    let result = ''
    await sync({ method: 'POST', headers: { 'sec-fetch-site': 'same-origin' },
      async *iterator() { yield JSON.stringify({ target }) } }, {
      writeHead: vi.fn(), end: (body: string) => { result = body },
    })
    expect(JSON.parse(result)).toMatchObject({ api: { operations: 7, paths: 4 } })
  }
  expect(refreshSwagger).toHaveBeenCalledOnce()
  expect(refreshCatalog).toHaveBeenCalledTimes(3)
})
