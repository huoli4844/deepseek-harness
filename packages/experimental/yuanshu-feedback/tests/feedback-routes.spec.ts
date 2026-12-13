/** 独立反馈的真实宿主路由测试；仅监听临时回环端口，不加载工作台或写云端数据。 */
import { Context } from '@deepseek-ai/cordis'
import WebServer from '@deepseek-ai/dsh-host-webserver'
import type { PeerScope } from '@deepseek-ai/dsh-client-connection'
import { expect, it, onTestFinished, vi } from 'vitest'
import { apply, Config, inject, name } from '../src/index.ts'

it('独立插件校验身份与来源，透传租户，确认回执且卸载清理路由', async () => {
  const ctx = new Context()
  onTestFinished(async () => { vi.unstubAllGlobals(); await ctx.fiber.dispose() })
  await ctx.plugin(WebServer, { host: '127.0.0.1', port: 0 })
  const controller = new AbortController()
  const peer: PeerScope = { id: 'feedback-test' as PeerScope['id'], ctx, principal: { kind: 'owner' },
    signal: controller.signal, interactions: 'none', async dispose() { controller.abort() } }
  ctx.on('webserver/authorize', () => ({ kind: 'allow', peer }), { global: true })
  const plugin = ctx.plugin({ name, inject, Config, apply }, { apiUrl: 'https://backend.test' })
  await plugin
  const endpoint = `${ctx.webServer.getOrigin()}/yuanshu-feedback`
  const send = fetch
  const upstream = vi.fn<typeof fetch>(async () => Response.json({ code: 200, data: { id: 1 } }))
  vi.stubGlobal('fetch', upstream)
  expect((await send(endpoint, { method: 'POST', headers: { 'sec-fetch-site': 'same-origin' } })).status).toBe(401)
  expect((await send(endpoint, { method: 'POST', headers: {
    authorization: 'Bearer employee', 'sec-fetch-site': 'cross-site',
  } })).status).toBe(403)
  expect(upstream).not.toHaveBeenCalled()
  const response = await send(endpoint, { method: 'POST', headers: {
    authorization: 'Bearer employee', 'sec-fetch-site': 'same-origin', 'X-Active-Tenant': 'tenant',
  }, body: JSON.stringify({ content: '问题描述', attachments: [], page_path: '/conversation', page_title: '对话' }) })
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ data: { submitted: true } })
  expect(upstream.mock.calls[0]?.[0]).toEqual(new URL('https://backend.test/api/v1/ai/feedback'))
  expect(upstream.mock.calls[0]?.[1]?.headers).toMatchObject({ authorization: 'Bearer employee', 'X-Active-Tenant': 'tenant' })
  expect(ctx.get('yuanshuAssistant')).toBeUndefined()
  await plugin.dispose()
  expect((await send(endpoint, { method: 'POST' })).status).toBe(404)
})
