/** 项目文档同源人工通道；校验浏览器来源、凭证与任务归属，不向模型注册写动作。 */
import type { Context } from '@deepseek-ai/cordis'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { BusinessForms } from '../yuanshu-business-forms/index.ts'
import type { ProjectDocuments } from './runtime.ts'
import { DocumentError, identifier, property } from '../../business-forms/project-document-model.ts'
import { documentSurface, selectionSurface } from '../../business-forms/project-document.ts'

const base = '/yuanshu-workbench/project-document'

function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json', 'x-content-type-options': 'nosniff' })
  res.end(JSON.stringify({ data }))
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    if (typeof chunk !== 'string' && !(chunk instanceof Uint8Array)) throw new DocumentError(400, 'invalid')
    const bytes = Buffer.from(chunk)
    size += bytes.length
    if (size > 512 * 1024) throw new DocumentError(413, 'large')
    chunks.push(bytes)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { throw new DocumentError(400, 'invalid') }
}

/** 注册单独的宿主路由；状态改变必须来自同源人工交互。 */
export function registerDocumentRoutes(ctx: Context, forms: BusinessForms, runtime: ProjectDocuments): void {
  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: base, auth: 'required', async handler(req, res) {
    const lifetime = new AbortController()
    const close = () => { lifetime.abort() }
    res.once('close', close)
    const signal = AbortSignal.any([lifetime.signal, AbortSignal.timeout(90_000)])
    try { await route(forms, runtime, req, res, signal) }
    catch (error) {
      const status = error instanceof DocumentError ? error.status : Number(property(error, 'status')) || 502
      ctx.logger.warn('项目文件处理失败：%s %s', req.method, status)
      if (!res.headersSent) send(res, status, { error: error instanceof DocumentError ? error.key : 'unavailable' })
    } finally { res.off('close', close) }
  } }), 'project-document: human routes')
}

async function route(forms: BusinessForms, runtime: ProjectDocuments, req: IncomingMessage, res: ServerResponse, signal: AbortSignal) {
  const url = new URL(req.url ?? '/', 'http://localhost'), action = url.pathname.slice(base.length)
  const reads = ['/pending', '/options', '/templates', '/file']
  const writes = ['/prepare', '/generate', '/upload', '/dismiss', '/cancel-selection']
  if (![...reads, ...writes].includes(action)) { send(res, 404, null); return }
  const method = reads.includes(action) ? 'GET' : 'POST'
  if (req.method !== method) { send(res, 405, null); return }
  if (method === 'POST' && (req.headers['sec-fetch-site'] !== 'same-origin'
    || (req.headers.origin !== undefined && new URL(req.headers.origin).host !== req.headers.host))) {
    send(res, 403, { error: 'access' }); return
  }
  const authorization = req.headers.authorization, tenant = req.headers['x-active-tenant']
  if (!authorization || !/^Bearer [^\s]+$/u.test(authorization) || typeof tenant !== 'string') throw new DocumentError(401, 'access')
  const session = identifier(url.searchParams.get('session_id'))
  const lease = forms.browser(session, { authorization, tenant })
  if (action === '/pending') {
    const data = await runtime.pending(lease)
    send(res, 200, { ...data, surface: data.job ? documentSurface(data.job) : null,
      selectionSurface: data.selection ? selectionSurface(data.selection) : null }); return
  }
  if (action === '/options') { send(res, 200, await runtime.options(lease, signal)); return }
  if (action === '/templates') {
    await runtime.authorize(lease)
    const page = Number(url.searchParams.get('page') ?? '1')
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000) throw new DocumentError(400, 'invalid')
    send(res, 200, await runtime.source.templates(lease.credential, identifier(url.searchParams.get('collection')),
      url.searchParams.get('keyword') ?? '', page, signal)); return
  }
  if (action === '/file') {
    const bytes = await runtime.bytes(lease, identifier(url.searchParams.get('id')))
    res.writeHead(200, { 'cache-control': 'no-store', 'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'x-content-type-options': 'nosniff' })
    res.end(bytes); return
  }
  if (action === '/cancel-selection') { runtime.cancelSelection(lease); send(res, 200, null); return }
  const input = await readBody(req)
  if (action === '/prepare') { send(res, 200, await runtime.prepare(lease, input, signal)); return }
  const id = identifier(property(input, 'id'))
  const data = action === '/generate' ? await runtime.generate(lease, id, input, signal)
    : action === '/upload' ? await runtime.upload(lease, id, input, signal) : await runtime.dismiss(lease, id, input)
  send(res, 200, data)
}
