/** 客户端日志上报路由：接收同源页面批量日志并追加到宿主日志文件。 */
import type { Context } from '@deepseek-ai/cordis'
import type { IncomingMessage } from 'node:http'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { LocalLogFileTooLargeError, type ClientLogEntry, type LocalLogHandle } from './local-log-file.ts'

/** 同源客户端日志写入路径。 */
const CLIENT_LOG_PATH = '/yuanshu-workbench/logs/client'
/** 本机日志目录查询路径。 */
const LOG_INFO_PATH = '/yuanshu-workbench/logs/info'
/** 设置页日志文件列表路径。 */
const LOG_FILES_PATH = '/yuanshu-workbench/logs/files'
/** 设置页单日日志内容路径。 */
const LOG_FILE_PATH = '/yuanshu-workbench/logs/file'
const MAX_BODY_BYTES = 262_144
const MAX_RECORDS = 200
const MAX_NAME_LENGTH = 120
const MAX_MESSAGE_LENGTH = 20_000
const LEVELS = new Set<string>(['error', 'warn', 'info', 'debug'])
const ENTRY_KEYS = new Set(['ts', 'level', 'name', 'message'])

async function readBody(req: IncomingMessage): Promise<string | undefined> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false }) as AsyncIterableIterator<string | Uint8Array>) {
    const bytes = Buffer.from(chunk)
    size += bytes.byteLength
    if (size > MAX_BODY_BYTES) return undefined
    chunks.push(bytes)
  }
  return Buffer.concat(chunks, size).toString('utf8')
}

function parseEntry(value: unknown): ClientLogEntry | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const entry = value as Record<string, unknown>
  if (Object.keys(entry).some(key => !ENTRY_KEYS.has(key))) return undefined
  const { ts, level, name, message } = entry
  if (typeof ts !== 'string' || !Number.isFinite(Date.parse(ts))) return undefined
  if (typeof level !== 'string' || !LEVELS.has(level)) return undefined
  if (typeof name !== 'string' || name.length === 0 || name.length > MAX_NAME_LENGTH) return undefined
  if (typeof message !== 'string' || message.length > MAX_MESSAGE_LENGTH) return undefined
  return { ts: new Date(ts).toISOString(), level: level as ClientLogEntry['level'], name, message }
}

/**
 * 注册客户端日志写入路由，仅接受同源页面提交的批量日志。
 * @param scope - 具备 webServer 的宿主上下文。
 * @param handle - 宿主日志写入句柄。
 */
export function registerClientLogRoute(scope: Context, handle: LocalLogHandle): void {
  scope.effect(() => scope.webServer.register({
    kind: 'exact', path: CLIENT_LOG_PATH, auth: 'required',
    async handler(req, res) {
      if (req.method !== 'POST') {
        res.writeHead(405, { 'cache-control': 'no-store' }).end()
        return
      }
      if (req.headers['sec-fetch-site'] !== 'same-origin') {
        res.writeHead(403, { 'cache-control': 'no-store' }).end()
        return
      }
      const body = await readBody(req).catch(() => undefined)
      if (body === undefined) {
        res.writeHead(413, { 'cache-control': 'no-store' }).end()
        return
      }
      let parsed: unknown
      try {
        parsed = JSON.parse(body)
      } catch {
        res.writeHead(400, { 'cache-control': 'no-store' }).end()
        return
      }
      const records = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>).records : undefined
      if (!Array.isArray(records) || records.length === 0 || records.length > MAX_RECORDS) {
        res.writeHead(400, { 'cache-control': 'no-store' }).end()
        return
      }
      const entries: ClientLogEntry[] = []
      for (const record of records) {
        const entry = parseEntry(record)
        if (entry === undefined) {
          res.writeHead(400, { 'cache-control': 'no-store' }).end()
          return
        }
        entries.push(entry)
      }
      handle.appendClientLog(entries)
      res.writeHead(204, { 'cache-control': 'no-store' }).end()
    },
  }), 'yuanshu: client log route')
}

/**
 * 注册本机日志目录查询路由，供个人配置记录日志文件夹地址。
 * @param scope - 具备 webServer 的宿主上下文。
 * @param handle - 宿主日志写入句柄。
 */
export function registerLogInfoRoute(scope: Context, handle: LocalLogHandle): void {
  scope.effect(() => scope.webServer.register({
    kind: 'exact', path: LOG_INFO_PATH, auth: 'required',
    handler(req, res) {
      if (req.method !== 'GET') {
        res.writeHead(405, { 'cache-control': 'no-store' }).end()
        return
      }
      if (req.headers['sec-fetch-site'] !== 'same-origin') {
        res.writeHead(403, { 'cache-control': 'no-store' }).end()
        return
      }
      res.writeHead(200, {
        'cache-control': 'no-store',
        'content-type': 'application/json; charset=utf-8',
      }).end(JSON.stringify({ directory: handle.directory }))
    },
  }), 'yuanshu: log info route')
}

function sendJson(res: { writeHead: (status: number, headers: Record<string, string>) => unknown; end: (body: string) => unknown },
  status: number, payload: object): void {
  res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(payload))
}

/**
 * 注册设置页日志文件查询路由：列出当前设备的每日日志并读取单个日志内容。
 * @param scope - 具备 webServer 的宿主上下文。
 * @param handle - 宿主日志写入句柄。
 */
export function registerLogFileRoutes(scope: Context, handle: LocalLogHandle): void {
  scope.effect(() => scope.webServer.register({
    kind: 'exact', path: LOG_FILES_PATH, auth: 'required',
    async handler(req, res) {
      if (req.method !== 'GET') { sendJson(res, 405, { error: '只支持读取日志列表' }); return }
      if (req.headers['sec-fetch-site'] !== 'same-origin') { sendJson(res, 403, { error: '请求来源无效' }); return }
      try {
        sendJson(res, 200, { directory: handle.directory, files: await handle.listFiles() })
      } catch (error) {
        scope.logger.warn('读取日志文件列表失败：%s', error instanceof Error ? error.message : String(error))
        sendJson(res, 500, { error: '读取日志列表失败' })
      }
    },
  }), 'yuanshu: log files route')
  scope.effect(() => scope.webServer.register({
    kind: 'exact', path: LOG_FILE_PATH, auth: 'required',
    async handler(req, res) {
      if (req.method !== 'GET') { sendJson(res, 405, { error: '只支持读取日志内容' }); return }
      if (req.headers['sec-fetch-site'] !== 'same-origin') { sendJson(res, 403, { error: '请求来源无效' }); return }
      const name = new URL(req.url ?? '/', 'http://localhost').searchParams.get('name') ?? ''
      if (name === '') { sendJson(res, 400, { error: '缺少日志文件名' }); return }
      try {
        const file = await handle.readFile(name)
        if (file === undefined) { sendJson(res, 404, { error: '日志文件不存在' }); return }
        sendJson(res, 200, file)
      } catch (error) {
        if (error instanceof LocalLogFileTooLargeError) { sendJson(res, 413, { error: error.message }); return }
        scope.logger.warn('读取日志文件失败：%s', error instanceof Error ? error.message : String(error))
        sendJson(res, 500, { error: '读取日志内容失败' })
      }
    },
  }), 'yuanshu: log file route')
}
