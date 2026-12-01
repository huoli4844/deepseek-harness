/** 控制台 SSO 同源路由：校验调用来源并代理票据申请，不打开或消费浏览器票据。 */
import type { Context } from '@deepseek-ai/cordis'
import { ConsoleSsoError, requestConsoleTicket } from './source.ts'

/** 注册显式点击触发的票据申请端点，随插件释放，不缓存响应或票据。 */
export function registerConsoleSsoRoutes(scope: Context, api: string): void {
  scope.effect(() => scope.webServer.register({
    kind: 'exact', path: '/yuanshu-workbench/console-ticket', auth: 'required',
    async handler(req, res) {
      const send = (status: number, payload: object): void => {
        res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' })
        res.end(JSON.stringify(payload))
      }
      if (req.method !== 'POST') { send(405, {}); return }
      if (req.headers['sec-fetch-site'] !== 'same-origin') { send(403, {}); return }
      const authorization = req.headers.authorization
      if (!authorization || !/^Bearer [^\s]+$/u.test(authorization)) { send(401, {}); return }
      const tenant = req.headers['x-active-tenant']
      const lifetime = new AbortController()
      const close = (): void => { lifetime.abort() }
      res.once('close', close)
      try {
        const data = await requestConsoleTicket(api, authorization, typeof tenant === 'string' ? tenant : undefined,
          AbortSignal.any([lifetime.signal, AbortSignal.timeout(20_000)]))
        send(200, { data })
      } catch (error) {
        if (lifetime.signal.aborted) return
        if (error instanceof ConsoleSsoError) { send(error.status, { message: error.message }); return }
        // 网络异常可能包含请求信息，日志仅记录业务动作与结果，不输出票据和凭据。
        scope.logger.warn('yuanshu: console ticket request failed')
        send(502, { message: '暂时无法连接 Web 登录服务，请稍后重试' })
      } finally { res.off('close', close) }
    },
  }), 'yuanshu: console SSO ticket route')
}
