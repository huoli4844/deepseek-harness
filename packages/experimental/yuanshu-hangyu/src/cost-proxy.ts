/** 航宇业务数据宿主代理：登录后只转发本机 Python API 的白名单只读概览。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { resolveDataRoute } from './data-route.ts'

/** 注册面向客户端的经营和制造概览代理路由。 */
export function registerCostProxy(ctx: Context): void {
  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'prefix', path: '/yuanshu-hangyu-data', auth: 'required',
      async handler(req, res) {
        if (req.method !== 'GET') {
          res.writeHead(405, { allow: 'GET' })
          res.end()
          return
        }
        const route = resolveDataRoute(req.url ?? '/')
        if ('status' in route) {
          res.writeHead(route.status)
          res.end()
          return
        }
        try {
          const response = await fetch(`http://127.0.0.1:8765${route.upstream}`, {
            signal: AbortSignal.timeout(8000),
          })
          const body = await response.text()
          if (body.length > 2_000_000 || !response.headers.get('content-type')?.includes('application/json')) {
            res.writeHead(502)
            res.end()
            return
          }
          try {
            JSON.parse(body)
          } catch {
            res.writeHead(502)
            res.end()
            return
          }
          res.writeHead(response.status, {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
            'x-content-type-options': 'nosniff',
          })
          res.end(body)
        } catch {
          res.writeHead(503, {
            'content-type': 'application/json; charset=utf-8',
            'cache-control': 'no-store',
          })
          res.end(JSON.stringify({ error: '航宇本地数据服务暂不可用，请启动 hangyu-backend。' }))
        }
      },
    }), 'yuanshu-hangyu: cost overview proxy')
  })
}
