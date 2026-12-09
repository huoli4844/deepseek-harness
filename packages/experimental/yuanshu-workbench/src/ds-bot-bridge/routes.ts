/** 工作群内嵌 DS Bot 对话：同源透明代理到 DS Bot 本地 API，令牌只在宿主侧使用。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { readFile } from 'node:fs/promises'
import { request as httpRequest } from 'node:http'
import { homedir } from 'node:os'
import { join } from 'node:path'

/** DS Bot 本地网关默认地址；可用 DS_BOT_API_URL 覆盖。 */
const DEFAULT_URL = 'http://127.0.0.1:17830'
/** 工作台内嵌入口前缀；其后必须紧跟 DS Bot 的 /v1/ 路径。 */
const PREFIX = '/yuanshu-workbench/ds-bot'

/**
 * 读取 DS Bot API 令牌：优先 DS_BOT_API_TOKEN，其次 DSH_HOME 下的令牌文件。
 * 令牌只在宿主进程内使用，不回传给浏览器。
 */
async function readToken(): Promise<string | undefined> {
  const fromEnv = process.env.DS_BOT_API_TOKEN?.trim()
  if (fromEnv !== undefined && fromEnv !== '') return fromEnv
  const home = process.env.DSH_HOME?.trim() ?? join(homedir(), '.dsh')
  try {
    const fromFile = (await readFile(join(home, 'ds-bot-api-token'), 'utf8')).trim()
    return fromFile === '' ? undefined : fromFile
  } catch {
    return undefined
  }
}

/** 注册工作群 DS Bot 代理；只放行 /v1 下的 GET 与 POST。 */
export function registerDsBotBridgeRoutes(scope: Context): void {
  scope.effect(() => scope.webServer.register({
    kind: 'prefix', path: PREFIX, auth: 'required',
    async handler(req, res) {
      const send = (status: number, message: string): void => {
        if (res.headersSent) { res.end(); return }
        res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
        res.end(JSON.stringify({ message }))
      }
      const url = new URL(req.url ?? '/', 'http://localhost')
      const suffix = url.pathname.slice(PREFIX.length)
      if (!suffix.startsWith('/v1/')) { send(404, '未知的 DS Bot 接口'); return }
      const method = req.method ?? 'GET'
      if (method !== 'GET' && method !== 'POST') { send(405, '不支持的请求方法'); return }
      if (method === 'POST' && req.headers['sec-fetch-site'] !== 'same-origin') { send(403, '请求来源无效'); return }
      const token = await readToken()
      if (token === undefined) { send(503, '未配置 DS Bot API 令牌'); return }
      const base = (process.env.DS_BOT_API_URL?.trim() ?? DEFAULT_URL).replace(/\/+$/u, '')
      const target = new URL(`${base}${suffix}`)
      target.search = url.search
      const headers: Record<string, string> = {
        authorization: `Bearer ${token}`,
        accept: typeof req.headers.accept === 'string' ? req.headers.accept : 'application/json',
      }
      const contentType = req.headers['content-type']
      if (typeof contentType === 'string') headers['content-type'] = contentType
      const idempotencyKey = req.headers['idempotency-key']
      if (typeof idempotencyKey === 'string') headers['idempotency-key'] = idempotencyKey
      const upstream = httpRequest(target, { method, headers }, (answer) => {
        const type = String(answer.headers['content-type'] ?? 'application/json')
        const streaming = type.includes('text/event-stream')
        res.writeHead(answer.statusCode ?? 502, {
          'content-type': type,
          'cache-control': 'no-store',
          ...(streaming ? { 'x-accel-buffering': 'no' } : {}),
        })
        answer.pipe(res)
      })
      upstream.on('error', (error: unknown) => {
        scope.logger.warn(`yuanshu: ds-bot bridge failed: ${error instanceof Error ? error.message : String(error)}`)
        send(502, 'DS Bot 服务不可达')
      })
      req.pipe(upstream)
    },
  }), 'yuanshu: ds bot bridge routes')
}
