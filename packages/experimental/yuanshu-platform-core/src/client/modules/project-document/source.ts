/** 项目文件界面唯一 I/O 入口；同源访问宿主与原生保存，不依赖 React。 */
import { documentSurface, isDocumentView, selectionSurface, type DocumentSelection, type PendingDocument } from '../../../business-forms/project-document.ts'
import { DocumentError, property, type DocumentView, type DocumentOption } from '../../../business-forms/project-document-model.ts'
import { ensureSessionBound } from '../business-forms/session-bind-coordinator.ts'

const base = '/yuanshu-workbench/project-document'
function headers(): Record<string, string> {
  const token = localStorage.getItem('workbench-client-token'), tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new DocumentError(401, 'access')
  return { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant }
}
async function request(session: string, path: string, signal: AbortSignal, body?: unknown): Promise<Response> {
  const send = () => fetch(`${base}${path}${path.includes('?') ? '&' : '?'}session_id=${encodeURIComponent(session)}`, {
    method: body === undefined ? 'GET' : 'POST', headers: { ...headers(), 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal, credentials: 'same-origin',
  })
  let response = await send()
  if (response.status === 403) {
    // 会话租约缺失或失效时由协调器单飞重新绑定一次，再重试原请求。
    try { await ensureSessionBound(session, signal) } catch { /* 绑定失败时保留原 403 响应。 */ }
    if (!signal.aborted) response = await send()
  }
  if (!response.ok) {
    const raw: unknown = await response.json().catch(() => null)
    const key = property(property(raw, 'data'), 'error')
    throw new DocumentError(response.status, typeof key === 'string' ? key : 'unavailable')
  }
  return response
}
async function json(session: string, path: string, signal: AbortSignal, body?: unknown): Promise<unknown> {
  return property(await (await request(session, path, signal, body)).json(), 'data')
}
function isOption(raw: unknown): raw is DocumentOption {
  return typeof property(raw, 'id') === 'string' && typeof property(raw, 'name') === 'string'
}
function isSelection(raw: unknown): raw is DocumentSelection {
  const projects = property(raw, 'projects'), collections = property(raw, 'collections')
  return typeof property(raw, 'id') === 'string' && typeof property(raw, 'query') === 'string'
    && Array.isArray(projects) && projects.every(isOption) && Array.isArray(collections) && collections.every(isOption)
}
/** 校验受控 A2UI 表面；拒绝不属于本地白名单的组件和动作。 */
export async function pendingDocument(session: string, signal: AbortSignal): Promise<PendingDocument> {
  const data = await json(session, '/pending', signal)
  const selection = property(data, 'selection'), job = property(data, 'job')
  if (selection !== null && (!isSelection(selection) || JSON.stringify(property(data, 'selectionSurface')) !== JSON.stringify(selectionSurface(selection)))) throw new DocumentError(502, 'response')
  if (job !== null && (!isDocumentView(job) || JSON.stringify(property(data, 'surface')) !== JSON.stringify(documentSurface(job)))) throw new DocumentError(502, 'response')
  if ((selection !== null && !isSelection(selection)) || (job !== null && !isDocumentView(job))) throw new DocumentError(502, 'response')
  return { selection, job }
}
/** 模板搜索由后台执行，并保留分页。 */
export async function searchTemplates(session: string, collection: string, keyword: string, page: number, signal: AbortSignal) {
  const params = new URLSearchParams({ collection, keyword, page: String(page) })
  const raw = await json(session, `/templates?${params}`, signal), templates = property(raw, 'templates')
  if (!Array.isArray(templates) || !templates.every(isOption)) throw new DocumentError(502, 'response')
  return { templates, page, total: Number(property(raw, 'total')) || 0 }
}
/** 读取可选择的上传知识库，授权由宿主和后台验证。 */
export async function documentOptions(session: string, signal: AbortSignal): Promise<readonly DocumentOption[]> {
  const raw = property(await json(session, '/options', signal), 'collections')
  if (!Array.isArray(raw) || !raw.every(isOption)) throw new DocumentError(502, 'response')
  return raw
}
/** 人工步骤返回真实任务投影，不把发起请求当作完成。 */
export async function documentAction(session: string, action: 'prepare' | 'generate' | 'upload' | 'dismiss' | 'cancel-selection', body: unknown, signal: AbortSignal): Promise<DocumentView | null> {
  const raw = await json(session, `/${action}`, signal, body)
  if (action === 'cancel-selection') return null
  if (!isDocumentView(raw)) throw new DocumentError(502, 'response')
  return raw
}
/** 将生成 DOCX 交给既有 Office 能力转换预览，不可用时仍允许保存原文件。 */
export async function previewDocument(session: string, id: string, signal: AbortSignal): Promise<string> {
  const blob = await (await request(session, `/file?id=${encodeURIComponent(id)}`, signal)).blob()
  const response = await fetch('/yuanshu-doclib/office/pdf?ext=docx', { method: 'POST',
    headers: { ...headers(), 'content-type': 'application/octet-stream' }, body: blob, signal })
  if (!response.ok) throw new DocumentError(response.status, 'preview')
  return URL.createObjectURL(await response.blob())
}
/** 容器在关闭、替换或卸载时释放预览。 */
export function releaseDocumentPreview(url: string): void { URL.revokeObjectURL(url) }

interface SaveResult { readonly status: 'saved' | 'cancelled' | 'requested'; readonly path?: string }
interface NativeFiles {
  readonly canSaveAs: boolean
  readonly save: (source: { readonly url: string; readonly name: string; readonly mediaType: string; readonly read: (signal: AbortSignal) => Promise<Blob> }, mode: 'saveAs' | 'download') => Promise<SaveResult>
}
function nativeFiles(value: unknown): value is NativeFiles {
  return typeof property(value, 'save') === 'function' && typeof property(value, 'canSaveAs') === 'boolean'
}
/** 桌面选择保存路径；浏览器只报告已发起下载，不宣称已写入磁盘。 */
export async function saveDocument(session: string, job: DocumentView, fileActions: unknown): Promise<SaveResult> {
  const read = async (signal: AbortSignal) => (await request(session, `/file?id=${encodeURIComponent(job.id)}`, signal)).blob()
  if (nativeFiles(fileActions)) return fileActions.save({ url: '', name: job.fileName,
    mediaType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', read }, fileActions.canSaveAs ? 'saveAs' : 'download')
  const url = URL.createObjectURL(await read(AbortSignal.timeout(30_000))), anchor = document.createElement('a')
  anchor.href = url; anchor.download = job.fileName; anchor.click()
  setTimeout(() => { URL.revokeObjectURL(url) }, 30_000)
  return { status: 'requested' }
}
