/** 公告同源代理路由：以当前员工身份读取生效公告，不处理界面或业务判断。 */
import type { Context } from '@deepseek-ai/cordis'

/** 公告代理路由地址，与客户端数据层保持一致。 */
export const NOTICES_ROUTE = '/yuanshu-workbench/notices/active'

/**
 * 注册生效公告只读代理；后台负责身份与数据范围校验。
 * @param scope - 已注入 webServer 的宿主上下文。
 * @param api - 元枢后台服务地址，不含末尾斜杠。
 */
export function registerNoticeRoutes(scope: Context, api: string): void {
  scope.effect(() => scope.webServer.register({
    kind: 'exact', path: NOTICES_ROUTE, auth: 'required',
    async handler(req, res) {
      const send = (status: number, payload?: object): void => {
        res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
        res.end(payload === undefined ? undefined : JSON.stringify(payload))
      }
      const authorization = req.headers.authorization
      if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) { send(401); return }
      if (req.method !== 'GET' || req.headers['sec-fetch-site'] !== 'same-origin') { send(403); return }
      const tenant = req.headers['x-active-tenant']
      if (typeof tenant !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/u.test(tenant)) { send(400); return }
      const incoming = new URL(req.url ?? '/', 'http://localhost')
      const remote = new URL('/api/v1/notices/active', api)
      remote.search = incoming.search
      try {
        const response = await fetch(remote, {
          method: 'GET', redirect: 'error', signal: AbortSignal.timeout(20_000),
          headers: { authorization, accept: 'application/json', 'X-Active-Tenant': tenant },
        })
        const text = await response.text()
        res.writeHead(response.status, {
          'cache-control': 'no-store',
          'content-type': 'application/json; charset=utf-8',
          'x-content-type-options': 'nosniff',
        })
        res.end(text)
      } catch (error) {
        scope.logger.warn('yuanshu: notice request failed', error instanceof Error ? error.name : 'unknown error')
        send(502, { error: '公告读取失败，请稍后重试' })
      }
    },
  }), 'yuanshu: active notices proxy')
}
