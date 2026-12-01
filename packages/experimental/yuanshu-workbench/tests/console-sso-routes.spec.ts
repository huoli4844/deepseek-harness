/** SSO 同源路由的来源校验、鉴权和生命周期测试，实际 HTTP 服务只监听回环临时端口。 */
import { Context } from '@deepseek-ai/cordis'
import type { PeerScope } from '@deepseek-ai/dsh-client-connection'
import WebServer from '@deepseek-ai/dsh-host-webserver'
import { expect, it, onTestFinished, vi } from 'vitest'
import { registerConsoleSsoRoutes } from '../src/console-sso/routes.ts'

it('跨站和无凭据请求不会申请票据，卸载插件会移除路由', async () => {
  const ctx = new Context()
  onTestFinished(async () => { vi.unstubAllGlobals(); await ctx.fiber.dispose() })
  await ctx.plugin(WebServer, { host: '127.0.0.1', port: 0 })
  const controller = new AbortController()
  const peer: PeerScope = { id: 'sso-test' as PeerScope['id'], ctx, principal: { kind: 'owner' },
    signal: controller.signal, interactions: 'none', async dispose() { controller.abort() } }
  ctx.on('webserver/authorize', () => ({ kind: 'allow', peer }), { global: true })
  const owner = ctx.plugin({ inject: ['webServer'], apply(scope: Context) { registerConsoleSsoRoutes(scope, 'https://backend.test') } })
  await owner
  const endpoint = `${ctx.webServer.getOrigin()}/yuanshu-workbench/console-ticket`
  const send = fetch
  const upstream = vi.fn<typeof fetch>(async () => Response.json({ code: 200, data: {
    url: 'https://backend.test/api/v1/auth/console-sso?ticket=once',
    expires_at: new Date(Date.now() + 90_000).toISOString(), expires_in: 89,
  } }))
  vi.stubGlobal('fetch', upstream)
  expect((await send(endpoint, { method: 'POST', headers: { 'sec-fetch-site': 'cross-site', authorization: 'Bearer employee' } })).status).toBe(403)
  expect((await send(endpoint, { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } })).status).toBe(401)
  expect((await send(endpoint)).status).toBe(405)
  expect(upstream).not.toHaveBeenCalled()
  const response = await send(endpoint, { method: 'POST', headers: {
    'sec-fetch-site': 'same-origin', authorization: 'Bearer employee', 'X-Active-Tenant': '7',
  } })
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(upstream).toHaveBeenCalledTimes(1)
  expect(upstream.mock.calls[0]?.[1]?.headers).toMatchObject({ 'X-Active-Tenant': '7' })
  await owner.dispose()
  expect((await send(endpoint, { method: 'POST' })).status).toBe(404)
})
