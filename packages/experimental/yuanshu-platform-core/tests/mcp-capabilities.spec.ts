import { afterEach, expect, it, vi } from 'vitest'
import { McpCapabilities, mcpProfileMatches, parseWorkbenchProfile, registerMcpCapabilities } from '../src/mcp-capabilities.ts'

afterEach(() => { vi.unstubAllGlobals() })

it('登录目录五分钟内复用，过期时合并并发刷新', async () => {
  let time = 0
  const now = () => time
  const cache = new McpCapabilities()
  const first = { toolNames: ['old'], truncated: false }
  const latest = { toolNames: ['new'], truncated: false }
  const load = vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(latest)
  expect(await cache.read(load, now)).toEqual(first)
  time = 299_999
  expect(await cache.read(load, now)).toEqual(first)
  expect(load).toHaveBeenCalledTimes(1)
  time += 1
  expect(await Promise.all([cache.read(load, now), cache.read(load, now)])).toEqual([latest, latest])
  expect(load).toHaveBeenCalledTimes(2)
})

it('刷新失败时不会让后续错误持续请求目录', async () => {
  let time = 0
  const now = () => time
  const cache = new McpCapabilities()
  const load = vi.fn().mockRejectedValue(new Error('offline'))
  await cache.read(load, now)
  time = 500
  await cache.read(load, now)
  expect(load).toHaveBeenCalledTimes(1)
})

it('账号切换重新授权后重置目录缓存并立即重新读取', async () => {
  let time = 0
  const now = () => time
  const cache = new McpCapabilities()
  const load = vi.fn()
    .mockResolvedValueOnce({ toolNames: ['old'], truncated: false })
    .mockResolvedValueOnce({ toolNames: ['new'], truncated: false })
  await cache.read(load, now)
  cache.reset()
  time = 1
  expect(await cache.read(load, now)).toEqual({ toolNames: ['new'], truncated: false })
  expect(load).toHaveBeenCalledTimes(2)
})

it('MCP 投影账号或租户与当前登录员工不一致时判为旧授权', () => {
  const employee = { tenantId: '7', userId: 9 }
  expect(mcpProfileMatches({ user_id: 9, tenant_id: '7' }, employee)).toBe(true)
  expect(mcpProfileMatches({ user_id: 8, tenant_id: '7' }, employee)).toBe(false)
  expect(mcpProfileMatches({ user_id: 9, tenant_id: '8' }, employee)).toBe(false)
})

it('解析工作台资料投影的新旧包装并识别旧账号', () => {
  const employee = { tenantId: '1', userId: 169 }
  const profile = { user_id: 12, tenant_id: '3' }
  expect(parseWorkbenchProfile({ structuredContent: { outcome: 'returned', data: profile } })).toEqual(profile)
  expect(parseWorkbenchProfile({ structuredContent: { data: profile } })).toEqual(profile)
  expect(mcpProfileMatches(parseWorkbenchProfile({ structuredContent: { outcome: 'returned', data: profile } }), employee)).toBe(false)
})

it('登录账号与 MCP 授权不一致时撤销旧授权', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('/user/me')) return Response.json({ data: { id: 169 } })
    if (url.endsWith('/user/tenants')) return Response.json({ data: { current: { id: 1, code: 'platform' } } })
    throw new Error('unexpected request')
  }))
  const signOut = vi.fn(async () => {})
  const servers = [{ name: 'yuanshu-workbench', status: { state: 'connected' } }]
  type Handler = (req: unknown, res: unknown) => void
  let handler: Handler | undefined
  const ctx = {
    effect: (fn: () => void) => { fn() },
    webServer: { register: (route: { handler: Handler }) => { handler = route.handler } },
    mcpManager: {
      list: () => servers,
      watch: async function* () { yield servers; await new Promise(() => {}) },
      projectionReader: () => async () => ({
        structuredContent: { outcome: 'returned', data: { user_id: 12, tenant_id: '3' } },
      }),
      refreshCatalog: vi.fn(),
      signOut,
      catalogTools: () => [],
    },
    logger: { info: vi.fn(), warn: vi.fn() },
  }
  registerMcpCapabilities(ctx as never, 'yuanshu-workbench', 'https://api.invalid', vi.fn())
  const res = { writeHead: vi.fn(() => res), end: vi.fn() }
  handler?.({
    method: 'POST', url: '/yuanshu-workbench/mcp-capabilities/login',
    headers: { authorization: 'Bearer token', 'x-active-tenant': '1', 'sec-fetch-site': 'same-origin' },
  }, res)
  await vi.waitFor(() => { expect(signOut).toHaveBeenCalledWith('yuanshu-workbench') })
})
