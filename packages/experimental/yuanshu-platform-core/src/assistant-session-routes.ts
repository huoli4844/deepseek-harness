/** 工作台会话只校验员工身份和会话归属，不请求日报权限。 */
import type { Context } from '@deepseek-ai/cordis'
import { loadEmployeeProfile, YuanShuIdentityUnavailable, YuanShuSessionExpired } from './employee.ts'
import { bindTodoOwner } from './todos/identity.ts'
import { bindOwner, SessionOwnershipError } from './plugins/yuanshu-work-evidence/index.ts'
import type { BusinessForms } from './plugins/yuanshu-business-forms/index.ts'
import type { WorkJournal } from './plugins/yuanshu-work-journal/index.ts'

/** 已启用业务工具时提供只读身份，具体操作仍需单独授权。 */
export function registerAssistantSessions(ctx: Context, api: string, business?: { forms: BusinessForms; journal: WorkJournal }): void {
  const base = '/yuanshu-workbench/assistant-session'
  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: base, auth: 'required', async handler(req, res) {
    const send = (status: number, data: unknown = null) => {
      res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ data }))
    }
    const url = new URL(req.url ?? '/', 'http://localhost')
    const bind = url.pathname === `${base}/bind`
    if (!bind && url.pathname !== `${base}/context`) { send(404); return }
    if (req.method !== (bind ? 'POST' : 'GET')) { send(405); return }
    const { authorization, origin, host } = req.headers
    const tenant = req.headers['x-active-tenant']
    if (bind && (req.headers['sec-fetch-site'] !== 'same-origin' ||
      (origin !== undefined && origin !== `http://${host}` && origin !== `https://${host}`))) { send(403); return }
    if (!authorization || !/^Bearer [^\s]+$/u.test(authorization) || typeof tenant !== 'string' ||
      !/^[A-Za-z0-9_-]{1,64}$/u.test(tenant)) { send(401); return }
    const lifetime = new AbortController()
    const close = () => { lifetime.abort() }
    res.once('close', close)
    try {
      const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(15_000)])
      const profile = await loadEmployeeProfile(api.replace(/\/+$/u, ''), { authorization, 'X-Active-Tenant': tenant }, signal)
      const { employee } = profile
      if (tenant !== employee.tenantId && tenant !== employee.tenantCode) { send(403); return }
      const identity = { user: employee.userId, tenant: Number(employee.tenantId) }
      if (!bind) { send(200, identity); return }
      const account = `${identity.tenant}:${identity.user}`
      if (url.searchParams.has('account') && url.searchParams.get('account') !== account) { send(403); return }
      const id = url.searchParams.get('session_id') ?? ''
      if (!/^[A-Za-z0-9_-]{1,128}$/u.test(id)) { send(400); return }
      const session = ctx.sessions.list().find(item => item.id === id)
      if (!session) { send(503); return }
      signal.throwIfAborted()
      let ownerBound = true
      try {
        await bindOwner(ctx, session, identity)
      } catch (error) {
        if (!(error instanceof SessionOwnershipError)) throw error
        if (url.searchParams.get('scope') !== 'query' || !error.queryable) { send(409, { code: 'new-session-required' }); return }
        ownerBound = false
      }
      if (ownerBound) {
        await business?.journal.follow(session, identity)
        signal.throwIfAborted()
        bindTodoOwner(session, profile)
      }
      business?.forms.bind({ session, identity, credential: { authorization, tenant }, verifiedAt: Date.now(), ownerBound })
      send(200, { bound: true, account })
    } catch (error) {
      if (res.destroyed) return
      if (error instanceof SessionOwnershipError) { send(409, { code: 'new-session-required' }); return }
      if (error instanceof YuanShuSessionExpired) { send(401); return }
      if (error instanceof YuanShuIdentityUnavailable && error.upstream === 403) { send(403); return }
      ctx.logger.warn('工作台会话请求失败 %s', url.pathname)
      send(502)
    } finally { res.off('close', close) }
  } }), 'yuanshu: assistant sessions')
}
