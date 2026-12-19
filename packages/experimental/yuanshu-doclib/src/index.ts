/** 资料库宿主注册：代理元枢知识库接口，并提供本地工作区文件服务。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-api-workspace-files'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { doclibProxyRoute } from './doclib-proxy.ts'
import { handleOfficePreview, OFFICE_PREVIEW_PATH } from './office-preview.ts'
import { handlePreviewWindow, PREVIEW_WINDOW_PATH } from './preview-window.ts'
import { handleWorkspaceRequest } from './workspace-handler.ts'
import z from '@deepseek-ai/schemastery'
import { loadYuanshuConfig } from '@deepseek-ai/dsh-yuanshu-config'

/** 稳定插件名，供 Loader 与补丁文件引用。 */
export const name = 'yuanshu-doclib'

/** 资料库插件配置。 */
export interface Config {
  /** 元枢后台 API 基地址覆盖；未填写时读取 config/yuanshu.json。 */
  apiUrl?: string
}

/** 配置校验与默认值。 */
export const Config: z<Config> = z.object({
  apiUrl: z.string(),
})

/** 上游查询与写请求超时（毫秒）。 */
const UPSTREAM_TIMEOUT_MS = 30_000

/** 上传转发超时（毫秒）：大文件按流传输，给足时间。 */
const UPLOAD_TIMEOUT_MS = 10 * 60_000

/** 预览字节流上限（字节）：资料库 v1 只预览常规文档，超出即拒绝。 */
const PREVIEW_MAX_BYTES = 64 * 1024 * 1024

/** JSON 写请求体上限（字节）：导入与存储配置只含少量字段。 */
const JSON_MAX_BYTES = 256 * 1024

/** 读取请求体，超出上限直接返回 undefined 由调用方拒绝。 */
async function readBody(req: IncomingMessage, limit: number): Promise<string | undefined> {
  const chunks: Uint8Array[] = []
  let total = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.byteLength
    if (total > limit) return undefined
    chunks.push(buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

/** 流式转发所需的 Node 扩展字段。 */
type StreamingInit = RequestInit & { readonly duplex?: 'half' }

/** 组装上游请求体：写路由读 JSON，上传路由直接把请求流转给上游。 */
async function prepareBody(
  req: IncomingMessage,
  decision: { readonly type: 'write' | 'upload' },
): Promise<{ readonly payload?: BodyInit; readonly contentType?: string }> {
  if (decision.type === 'upload') {
    const contentType = typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : undefined
    const payload = Readable.toWeb(req) as unknown as BodyInit
    return contentType === undefined ? { payload } : { payload, contentType }
  }
  const method = req.method ?? 'GET'
  if (method === 'DELETE' || method === 'GET') return {}
  const payload = await readBody(req, JSON_MAX_BYTES)
  if (payload === undefined) throw new Error('payload-too-large')
  return { payload, contentType: 'application/json' }
}

/**
 * 转发资料库请求到元枢后台。
 * 查询与预览为 GET；文档删除、导入与 NAS 配置为写；上传按字节流转发。
 */
async function proxyDoclibRequest(
  req: IncomingMessage,
  res: ServerResponse,
  api: string,
  authorization: string,
  activeTenant: string | undefined,
  signal: AbortSignal,
): Promise<void> {
  const incoming = new URL(req.url ?? '/', 'http://localhost')
  const method = req.method ?? 'GET'
  const decision = doclibProxyRoute(incoming.pathname, method)
  if (decision === undefined) {
    res.writeHead(404, { 'cache-control': 'no-store' })
    res.end()
    return
  }
  if (decision.type === 'method') {
    res.writeHead(405, { allow: decision.allow, 'cache-control': 'no-store' })
    res.end()
    return
  }
  const headers: Record<string, string> = { authorization, accept: '*/*' }
  if (activeTenant !== undefined && activeTenant !== '') headers['X-Active-Tenant'] = activeTenant
  let payload: BodyInit | undefined
  if (decision.type === 'write' || decision.type === 'upload') {
    let prepared: Awaited<ReturnType<typeof prepareBody>>
    try {
      prepared = await prepareBody(req, decision)
    } catch {
      res.writeHead(413, { 'cache-control': 'no-store' })
      res.end()
      return
    }
    payload = prepared.payload
    if (prepared.contentType !== undefined) headers['content-type'] = prepared.contentType
    const length = req.headers['content-length']
    if (decision.type === 'upload' && typeof length === 'string') headers['content-length'] = length
  }
  const remote = new URL(`${api}${decision.remote}`)
  remote.search = incoming.search
  const init: StreamingInit = {
    method,
    headers,
    signal,
    redirect: 'error',
    ...(payload === undefined ? {} : { body: payload }),
    ...(decision.type === 'upload' ? { duplex: 'half' } : {}),
  }
  const response = await fetch(remote, init)
  if (decision.type === 'download' && response.ok && response.body !== null) {
    res.writeHead(response.status, {
      'cache-control': 'no-store',
      'content-type': response.headers.get('content-type') ?? 'application/octet-stream',
      'content-disposition': response.headers.get('content-disposition') ?? 'attachment',
      'x-content-type-options': 'nosniff',
    })
    await pipeline(Readable.fromWeb(response.body as import('node:stream/web').ReadableStream), res, { signal })
    return
  }
  if (decision.type === 'preview') {
    // 原文预览：透传上游字节流与内容类型，客户端据此构造本地预览。
    const bytes = await response.arrayBuffer()
    if (bytes.byteLength > PREVIEW_MAX_BYTES) {
      res.writeHead(413, { 'cache-control': 'no-store' })
      res.end()
      return
    }
    res.writeHead(response.status, {
      'cache-control': 'no-store',
      'content-length': String(bytes.byteLength),
      'content-type': response.headers.get('content-type') ?? 'application/octet-stream',
      'x-content-type-options': 'nosniff',
    })
    res.end(new Uint8Array(bytes))
    return
  }
  const result = new Uint8Array(await response.arrayBuffer())
  res.writeHead(response.status, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
  })
  res.end(result)
}

/**
 * 注册资料库同源代理与工作区文件服务。
 * @param ctx - 插件上下文。
 * @param config - 元枢后台 API 基地址。
 */
export function apply(ctx: Context, config: Config): void {
  const api = (config.apiUrl ?? loadYuanshuConfig().endpoints.doclibApi).replace(/\/+$/u, '')
  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({
      kind: 'prefix',
      path: '/yuanshu-doclib',
      // 独立预览窗口页需要匿名加载（新窗口不带 Bearer），其余路径仍要求令牌。
      auth: request => request.url.pathname === PREVIEW_WINDOW_PATH ? 'anonymous' : 'required',
      async handler(req, res) {
        const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
        // 独立预览窗口页本身是自包含 HTML，先于 Bearer 校验直接返回，不转发云端。
        if (pathname === PREVIEW_WINDOW_PATH) {
          handlePreviewWindow(req, res)
          return
        }
        const authorization = req.headers.authorization
        if (authorization === undefined || !/^Bearer [^\s]+$/u.test(authorization)) {
          res.writeHead(401, { 'cache-control': 'no-store' })
          res.end()
          return
        }
        // Office 预览由宿主 officeKit 在本机转换成 PDF，必须早于远端代理拦截，不转发云端。
        if (pathname === OFFICE_PREVIEW_PATH) {
          await handleOfficePreview(scope, req, res, (message) => { scope.logger.warn(message) })
          return
        }
        if (pathname.startsWith('/yuanshu-doclib/workspace/')) {
          const files = ctx.get('workspaceFiles')
          if (files === undefined) {
            res.writeHead(503, { 'cache-control': 'no-store', 'content-type': 'application/json' })
            res.end(JSON.stringify({ error: 'workspace service unavailable' }))
            return
          }
          await handleWorkspaceRequest(req, res, {
            scopeOf: sessionId => files.scopeOf(sessionId as Parameters<typeof files.scopeOf>[0]),
            warn: (message, cause) => { scope.logger.warn(message, cause) },
          })
          return
        }
        const isUpload = pathname === '/yuanshu-doclib/files/upload' || pathname === '/yuanshu-doclib/drive/upload'
        const lifetime = new AbortController()
        const close = () => { lifetime.abort() }
        res.once('close', close)
        try {
          await proxyDoclibRequest(
            req,
            res,
            api,
            authorization,
            typeof req.headers['x-active-tenant'] === 'string' ? req.headers['x-active-tenant'] : undefined,
            AbortSignal.any([
              lifetime.signal,
              AbortSignal.timeout(isUpload ? UPLOAD_TIMEOUT_MS : UPSTREAM_TIMEOUT_MS),
            ]),
          )
        } catch (error) {
          if (!lifetime.signal.aborted && !res.headersSent) {
            scope.logger.warn('YuanShu doclib API unavailable', error instanceof Error ? error.name : 'unknown error')
            res.writeHead(502, { 'cache-control': 'no-store', 'content-type': 'application/json' })
            res.end(JSON.stringify({ error: 'YuanShu doclib API unavailable' }))
          }
        } finally {
          res.off('close', close)
        }
      },
    }), 'doclib: knowledge-base API')
  })
}
