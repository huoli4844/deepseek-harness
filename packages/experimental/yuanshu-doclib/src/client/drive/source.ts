/** 网盘数据层：经资料中心宿主代理访问当前员工的个人与公共空间。 */
export type DriveArea = 'personal' | 'public'

/** 后台网盘条目。 */
export interface DriveEntry {
  readonly id: number
  readonly parentId: number
  readonly name: string
  readonly kind: 'folder' | 'file'
  readonly size: number
  readonly updatedAt: string
}

/** 后台目录分页。 */
export interface DrivePage {
  readonly entries: readonly DriveEntry[]
  readonly path: readonly DriveEntry[]
  readonly total: number
}

function headers(): Headers {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw new Error('login')
  return new Headers({ authorization: `Bearer ${token}`, 'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '' })
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('invalid-response')
  return value as Record<string, unknown>
}

function envelope(value: unknown): Record<string, unknown> {
  const result = record(value)
  if (result.code !== 0 && result.code !== 200) throw new Error('drive-rejected')
  return result
}

function entry(value: unknown): DriveEntry {
  const raw = record(value)
  if (typeof raw.id !== 'number' || typeof raw.name !== 'string' || (raw.kind !== 'folder' && raw.kind !== 'file')) {
    throw new Error('invalid-response')
  }
  return {
    id: raw.id,
    parentId: typeof raw.parent_id === 'number' ? raw.parent_id : 0,
    name: raw.name,
    kind: raw.kind,
    size: typeof raw.size_bytes === 'number' ? raw.size_bytes : 0,
    updatedAt: typeof raw.updated_at === 'string' ? raw.updated_at : '',
  }
}

function breadcrumb(value: unknown): DriveEntry {
  const raw = record(value)
  // 后台目录路径项目前把文件夹 kind 返回为空串；路径项只代表文件夹。
  return entry(raw.kind === '' ? { ...raw, kind: 'folder' } : raw)
}

function params(area: DriveArea, parent: number): URLSearchParams {
  return new URLSearchParams({ area, parent: String(parent) })
}

function checked(response: Response): Response {
  if (!response.ok) throw new Error(`http-${response.status}`)
  return response
}

/** 读取指定目录的一页，搜索与排序在调用方根据全部页完成。 */
export async function listDrive(area: DriveArea, parent: number, page: number, signal: AbortSignal): Promise<DrivePage> {
  const query = params(area, parent)
  query.set('page', String(page))
  query.set('page_size', '100')
  const response = checked(await fetch(`/yuanshu-doclib/drive/entries?${query}`, { headers: headers(), signal }))
  const data = record(envelope(await response.json()).data)
  if (!Array.isArray(data.entries) || !Array.isArray(data.path) || typeof data.total !== 'number') throw new Error('invalid-response')
  return { entries: data.entries.map(entry), path: data.path.map(breadcrumb), total: data.total }
}

/** 上传文件，目录和空间均显式传递，避免后台默认落到公共空间。 */
export async function uploadDrive(area: DriveArea, parent: number, file: File, signal: AbortSignal): Promise<void> {
  const body = new FormData()
  body.append('file', file)
  const response = checked(await fetch(`/yuanshu-doclib/drive/upload?${params(area, parent)}`, {
    method: 'POST', headers: headers(), body, signal,
  }))
  envelope(await response.json())
}

/** 在个人空间内建立产物目录，返回服务端生成的目录编号。 */
export async function createDriveFolder(parent: number, name: string, signal: AbortSignal): Promise<number> {
  const requestHeaders = headers()
  requestHeaders.set('content-type', 'application/json')
  const response = checked(await fetch(`/yuanshu-doclib/drive/folders?${params('personal', parent)}`, {
    method: 'POST', headers: requestHeaders,
    body: JSON.stringify({ name }), signal,
  }))
  const data = record(envelope(await response.json()).data)
  if (typeof data.id !== 'number') throw new Error('invalid-response')
  return data.id
}

/** 按工作区当前标题重命名已有个人网盘文件夹。 */
export async function renameDriveFolder(id: number, name: string, signal: AbortSignal): Promise<void> {
  const requestHeaders = headers()
  requestHeaders.set('content-type', 'application/json')
  const query = new URLSearchParams({ area: 'personal' })
  const response = checked(await fetch(`/yuanshu-doclib/drive/entries/${id}?${query}`, {
    method: 'PATCH', headers: requestHeaders, body: JSON.stringify({ name }), signal,
  }))
  envelope(await response.json())
}

/** 下载网盘文件原始字节；文件名由已校验的目录条目提供。 */
export async function downloadDrive(area: DriveArea, id: number, signal: AbortSignal): Promise<Blob> {
  const query = new URLSearchParams({ area })
  return checked(await fetch(`/yuanshu-doclib/drive/entries/${id}/download?${query}`, {
    headers: headers(), signal,
  })).blob()
}
