/** 批量导入界面数据层；只上传 File 的字节副本，无任何源文件写回或删除能力。 */
import { importSurface, type ImportView } from '../../../business-forms/batch-import.ts'
import { field } from '../../../business-forms/model.ts'
import { parseDynamicField } from '../../../business-forms/dynamic-record.ts'
import { ImportError } from '../../../business-forms/batch-import.ts'
import { ensureSessionBound } from '../business-forms/session-bind-coordinator.ts'

const base = '/yuanshu-workbench/batch-import'
function headers(): Record<string, string> {
  const token = localStorage.getItem('workbench-client-token'), tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new ImportError(401, 'access')
  return { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant }
}
async function request(session: string, path: string, signal: AbortSignal, payload?: unknown, file?: File): Promise<unknown> {
  const send = () => fetch(`${base}${path}${path.includes('?') ? '&' : '?'}session_id=${encodeURIComponent(session)}`, {
    method: payload === undefined && !file ? 'GET' : 'POST', signal, credentials: 'same-origin',
    headers: { ...headers(), 'content-type': file ? 'application/octet-stream' : 'application/json' },
    ...(file ? { body: file } : payload === undefined ? {} : { body: JSON.stringify(payload) }),
  })
  let response = await send()
  if (response.status === 403) {
    // 会话租约缺失或失效时由协调器单飞重新绑定一次，再重试原请求。
    try { await ensureSessionBound(session, signal) } catch { /* 绑定失败时保留原 403 响应。 */ }
    if (!signal.aborted) response = await send()
  }
  const raw: unknown = await response.json()
  if (!response.ok) {
    const key = field(field(raw, 'data'), 'error')
    throw new ImportError(response.status, typeof key === 'string' ? key : 'unavailable')
  }
  return field(raw, 'data')
}
function isView(value: unknown): value is ImportView {
  const fields = field(value, 'fields'), rows = field(value, 'rows'), columns = field(value, 'columns')
  const steps = field(value, 'steps'), activeStep = field(value, 'activeStep'), plan = field(value, 'plan')
  return typeof field(value, 'id') === 'string' && typeof field(value, 'title') === 'string'
    && typeof field(value, 'fileName') === 'string' && typeof field(value, 'revision') === 'number'
    && Array.isArray(fields) && fields.length <= 100 && fields.every(def => parseDynamicField(def) !== undefined)
    && Array.isArray(rows) && rows.length <= 2000 && rows.every(row => typeof field(row, 'id') === 'string'
      && Array.isArray(field(row, 'cells')) && typeof field(row, 'overrides') === 'object')
    && Array.isArray(columns) && columns.every(column => typeof column === 'string')
    && typeof field(value, 'mapping') === 'object' && typeof field(value, 'counts') === 'object'
    && Array.isArray(field(value, 'sheets')) && typeof field(value, 'running') === 'boolean'
    && (plan === undefined || Array.isArray(plan) && plan.length <= 16 && plan.every((candidate) => {
      const header = field(candidate, 'header')
      return typeof field(candidate, 'title') === 'string' && typeof field(candidate, 'sheet') === 'string'
      && typeof header === 'number' && Number.isInteger(header) && header >= 1
      && typeof field(candidate, 'current') === 'boolean'
      && ['matched', 'missing', 'references'].every((key) => {
        const values = field(candidate, key)
        return Array.isArray(values) && values.length <= 100 && values.every(item => typeof item === 'string')
      })
    }))
    && (steps === undefined || Array.isArray(steps) && steps.length >= 2 && steps.length <= 8
      && typeof activeStep === 'number' && Number.isInteger(activeStep) && activeStep >= 0 && activeStep < steps.length
      && steps.every(step => typeof field(step, 'title') === 'string'
        && ['total', 'selected', 'success', 'failed', 'uncertain'].every(key => typeof field(step, key) === 'number')))
}
/** 验证宿主受控 A2UI 表面，不接受模型自定义提交地址或布局。 */
export async function pendingImport(session: string, signal: AbortSignal): Promise<ImportView | null> {
  const raw = await request(session, '/pending', signal), view = field(raw, 'view')
  if (view === null) return null
  if (!isView(view) || JSON.stringify(field(raw, 'surface')) !== JSON.stringify(importSurface(view))) throw new ImportError(502, 'surface')
  return view
}
/** 整批确认、停止和副本修改均走人工通道。 */
export async function importAction(session: string, id: string, action: 'update' | 'submit' | 'cancel' | 'dismiss',
  payload: object, signal: AbortSignal): Promise<ImportView> {
  const value = await request(session, `/${action}?id=${encodeURIComponent(id)}`, signal, payload)
  if (!isView(value)) throw new ImportError(502, 'surface')
  return value
}
/** 上传原始字节副本；File 对象只读，无文件句柄、原路径或写权限。 */
export async function uploadImportFile(session: string, id: string, file: File, signal: AbortSignal,
  allowCachedFormulas = false): Promise<ImportView> {
  if (file.size > 8 * 1024 * 1024) throw new ImportError(413, 'large')
  const raw = await request(session, `/file?id=${encodeURIComponent(id)}&name=${encodeURIComponent(file.name)}${allowCachedFormulas ? '&cached=1' : ''}`,
    signal, undefined, file)
  if (!isView(raw)) throw new ImportError(502, 'surface')
  return raw
}
