/** MCP registration keeps connection startup and request budgets independent. */
import { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-mcp-account'
import type {} from '@deepseek-ai/dsh-mcp-manager'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { expect, it, onTestFinished, vi } from 'vitest'
import { Config, apply } from '../src/index.ts'

it('leaves omitted endpoint defaults to config/yuanshu.json', async () => {
  const result = await Config['~standard'].validate({ mcp: {
    url: 'http://localhost:8081/api/v1/client/mcp',
    clientId: 'dsh-yuanshu',
    apiUrl: 'http://localhost:8081',
    requestTimeoutMs: 90_000,
  } })
  expect(result).toMatchObject({ value: {
    mcp: { requestTimeoutMs: 90_000 },
    data: {},
  } })
})

it.each([
  30_000,
  15_000,
])('registers MCP with a separate startup budget (%i ms)', async (startupTimeoutMs) => {
  const root = new Context()
  onTestFinished(async () => { await root.fiber.dispose() })
  const register = vi.fn(() => () => {})
  root.provide('mcpManager', { register } as never)
  root.provide('mcpAccounts', { register: () => () => {} } as never)
  const config: Config = {
    mcp: {
      url: 'http://localhost:8081/api/v1/client/mcp',
      clientId: 'dsh-yuanshu',
      apiUrl: 'http://localhost:8081',
      startupTimeoutMs,
      requestTimeoutMs: 90_000,
    },
    data: { apiUrl: 'https://8-148-158-251.sslip.io' },
  }

  const plugin = root.use({ apply: (ctx) => { apply(ctx, config) } })
  await plugin
  await vi.waitFor(() => {
    expect(register).toHaveBeenCalledWith('yuanshu-workbench', expect.objectContaining({
      startupTimeoutMs,
      toolCallTimeoutMs: 90_000,
    }))
  })
})

it.each([[true, 'missing'], [false, 'missing'], [true, 'expired']] as const)('登录后对等待授权状态自动预授权（租户匹配：%s，原因：%s）', async (tenantMatches, reason) => {
  const root = new Context()
  onTestFinished(async () => {
    await root.fiber.dispose()
    vi.unstubAllGlobals()
  })
  const name = 'yuanshu-workbench'
  const api = 'https://backend.test'
  const callback = 'http://localhost:4321/callback?state=test'
  const consent = new URL('/api/v1/mcp/oauth/authorize', api)
  consent.searchParams.set('redirect_uri', 'http://localhost:4321/callback')
  consent.searchParams.set('state', 'test')
  const missing = { name, status: { state: 'waiting-authorization', reason } }
  const connected = { name, status: { state: 'connected' } }
  const refreshCatalog = vi.fn(async () => [])
  const startAuthorization = vi.fn(async () => ({ id: 'attempt' }))
  const cancelAuthorization = vi.fn(async () => {})
  const connectedView = Promise.withResolvers<typeof connected>()
  let granted = false
  const fetchMock = vi.fn(async (input: URL | string) => {
    const url = String(input)
    if (url === api + '/api/v1/user/me') return Response.json({ data: { id: 5 } })
    if (url === api + '/api/v1/user/tenants') return Response.json({ data: { current: { id: 9, code: 'tenant' } } })
    if (url === api + '/api/v1/mcp/oauth/preauthorize') return Response.json({ redirect_uri: callback + '&code=test' })
    if (url === callback + '&code=test') {
      granted = true
      connectedView.resolve(connected)
      return new Response(null, { status: 204 })
    }
    throw new Error('意外的后台请求')
  })
  vi.stubGlobal('fetch', fetchMock)
  type Route = { path: string; handler: (req: IncomingMessage, res: ServerResponse) => void | Promise<void> }
  const routes = new Map<string, Route>()
  root.provide('webServer', { register(route: Route) {
    routes.set(route.path, route)
    return () => { routes.delete(route.path) }
  } } as never)
  root.provide('mcpManager', {
    list: () => [granted ? connected : missing],
    watch: async function* () {
      if (startAuthorization.mock.calls.length === 0) {
        yield [missing]
        // 重复登录上报可能先于监听器发起授权，监听器要等到连接通知再刷新目录。
        if (tenantMatches) yield [await connectedView.promise]
      } else {
        yield [{ ...missing, authorization: { id: 'attempt', phase: 'waiting-browser', authorizationUrl: consent.href } }]
        if (granted) yield [{ ...connected, authorization: { id: 'attempt', phase: 'authorized' } }]
      }
    },
    startAuthorization, cancelAuthorization, refreshCatalog,
    projectionReader: () => async () => ({ structuredContent: { data: { user_id: 5, tenant_id: '9' } } }),
    catalogTools: () => [],
  } as never)
  const config: Config = {
    mcp: { url: api + '/api/v1/client/mcp', apiUrl: api, clientId: 'dsh-yuanshu', startupTimeoutMs: 30_000, requestTimeoutMs: 30_000 },
    data: { apiUrl: api },
  }
  await root.use({ apply: (ctx) => { apply(ctx, config) } })
  const route = routes.get('/yuanshu-workbench/mcp-capabilities/login')
  if (!route) throw new Error('缺少 MCP 登录路由')
  const end = vi.fn()
  const writeHead = vi.fn(() => ({ end }))
  const req = { method: 'POST', headers: { 'sec-fetch-site': 'same-origin', authorization: 'Bearer employee',
    'x-active-tenant': tenantMatches ? '9' : '8' } }
  await route.handler(req as never, { writeHead } as never)
  await route.handler(req as never, { writeHead } as never)
  expect(writeHead).toHaveBeenCalledWith(202, { 'cache-control': 'no-store' })
  if (tenantMatches) {
    await vi.waitFor(() => { expect(refreshCatalog).toHaveBeenCalledOnce() })
    expect(startAuthorization).toHaveBeenCalledExactlyOnceWith(name)
    expect(cancelAuthorization).toHaveBeenCalledExactlyOnceWith(name, 'attempt')
    expect(fetchMock.mock.calls.filter(([url]) => String(url) === api + '/api/v1/mcp/oauth/preauthorize')).toHaveLength(1)
  } else {
    await vi.waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(2) })
    expect(startAuthorization).not.toHaveBeenCalled()
    expect(refreshCatalog).not.toHaveBeenCalled()
  }
})
