/** 批量导入同源人工通道；上传仅读取请求副本，写入业务数据必须点击整批确认。 */
import type { Context } from '@deepseek-ai/cordis'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { BatchImports } from './runtime.ts'
import { ImportError, importProblems, importSurface } from '../../business-forms/batch-import.ts'
import { field } from '../../business-forms/model.ts'
import { executeImport } from './execute.ts'
import type { ImportJob } from './storage.ts'
import { isAnalysisAction } from './analysis-action.ts'

const base = '/yuanshu-workbench/batch-import'
function send(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json', 'x-content-type-options': 'nosniff' })
  res.end(JSON.stringify({ data }))
}
async function body(req: IncomingMessage, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    if (typeof chunk !== 'string' && !(chunk instanceof Uint8Array)) throw new ImportError(400, 'invalid')
    const bytes = Buffer.from(chunk)
    size += bytes.length
    if (size > limit) throw new ImportError(413, 'large')
    chunks.push(bytes)
  }
  return Buffer.concat(chunks)
}
/** 后台任务独立于一次 HTTP 响应；轮询进度，取消停止新调度而不假装回滚已发送请求。 */
export function registerImportRoutes(ctx: Context, runtime: BatchImports, onFailure: (job: ImportJob) => Promise<void>): void {
  ctx.effect(() => ctx.webServer.register({ kind: 'prefix', path: base, auth: 'required', async handler(req, res) {
    try { await route(ctx, runtime, req, res, onFailure) }
    catch (error) {
      const status = error instanceof ImportError ? error.status : Number(field(error, 'status')) || 502
      ctx.logger.warn('批量导入请求未完成：%s %s', req.method, status)
      if (!res.headersSent) send(res, status, { error: error instanceof ImportError ? error.key : 'unavailable' })
    }
  } }), 'batch-import: human routes')
}
async function route(ctx: Context, runtime: BatchImports, req: IncomingMessage, res: ServerResponse,
  onFailure: (job: ImportJob) => Promise<void>) {
  const url = new URL(req.url ?? '/', 'http://localhost'), action = url.pathname.slice(base.length)
  if (!['/pending', '/file', '/update', '/submit', '/cancel', '/dismiss'].includes(action)) { send(res, 404, null); return }
  const method = action === '/pending' ? 'GET' : 'POST'
  if (req.method !== method) { send(res, 405, null); return }
  if (method === 'POST' && (req.headers['sec-fetch-site'] !== 'same-origin'
    || req.headers.origin !== undefined && new URL(req.headers.origin).host !== req.headers.host)) throw new ImportError(403, 'access')
  const authorization = req.headers.authorization, tenant = req.headers['x-active-tenant'], session = url.searchParams.get('session_id')
  if (!authorization || !/^Bearer [^\s]+$/u.test(authorization) || typeof tenant !== 'string' || !session) throw new ImportError(401, 'access')
  const lease = runtime.forms.browser(session, { authorization, tenant })
  if (action === '/pending') {
    const view = await runtime.pending(lease)
    send(res, 200, { view, surface: view ? importSurface(view) : null }); return
  }
  const id = url.searchParams.get('id')
  if (!id || !/^[0-9a-f-]{36}$/u.test(id)) throw new ImportError(400, 'invalid')
  const job = await runtime.get(lease, id)
  if (action === '/cancel') { runtime.cancel(id); send(res, 200, runtime.view(job)); return }
  if (action === '/dismiss') { send(res, 200, await runtime.dismiss(lease, id)); return }
  await runtime.authorize(lease, job.action)
  if (action === '/file') {
    const name = url.searchParams.get('name')
    if (!name || name.length > 160) throw new ImportError(400, 'format')
    const cached = url.searchParams.get('cached')
    if (cached !== null && cached !== '1') throw new ImportError(400, 'invalid')
    send(res, 200, await runtime.file(lease, id, await body(req, 8 * 1024 * 1024), name, cached === '1')); return
  }
  let raw: unknown
  try { raw = JSON.parse((await body(req, 512 * 1024)).toString('utf8')) }
  catch { throw new ImportError(400, 'invalid') }
  if (action === '/update') { send(res, 200, await runtime.update(lease, id, raw)); return }
  if (runtime.busy.has(id)) throw new ImportError(409, 'busy')
  if (isAnalysisAction(job.action)) throw new ImportError(409, 'prerequisite')
  if (field(raw, 'revision') !== job.view.revision) throw new ImportError(409, 'changed')
  if (job.steps?.slice(0, job.activeStep ?? 0).some(step => !step.view.rows.some(row => row.included !== false)
    || step.view.rows.some(row => row.included !== false && row.state !== 'success'))) throw new ImportError(409, 'prerequisite')
  if (importProblems(job.view, job.view.rows).size) throw new ImportError(422, 'validation')
  if (!job.view.rows.some(row => row.included !== false && (row.state === 'pending' || row.state === 'failed'))) {
    throw new ImportError(409, 'empty')
  }
  // 执行函数先占用任务锁，立即响应后由现有会话轮询刷新结果，避免浏览器超时误报整批失败。
  const execution = executeImport(runtime, lease, id, field(raw, 'revision'), onFailure)
  void execution.catch(async (error: unknown) => {
    ctx.logger.warn('批量导入执行停止：%s', error instanceof Error ? error.message : 'unknown')
    const current = runtime.jobs.get(id)
    if (!current) return
    const view = { ...current.view, error: error instanceof ImportError ? error.key : 'cache',
      rows: current.view.rows.map(row => row.state === 'sending' ? { ...row, state: 'uncertain' as const, error: 'uncertain' } : row) }
    runtime.jobs.set(id, { ...current, view })
    await runtime.persist(lease, { ...current, view }).catch(() => {})
    await onFailure({ ...current, view }).catch(() => {})
  })
  await Promise.resolve()
  send(res, 202, runtime.view(await runtime.get(lease, id)))
}
