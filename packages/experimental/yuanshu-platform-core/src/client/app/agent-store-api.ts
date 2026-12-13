/** 智能体设置的数据层：经工作台同源代理读取后台与本机包，不接触后台凭据。 */
const BASE = '/yuanshu-workbench/agent-store'

/** 后台智能体包摘要。 */
export interface RemoteAgentEntry {
  readonly code: string
  readonly name: string
  readonly description: string
  readonly versions?: readonly string[]
  readonly latestVersion?: string
  readonly status?: string
}

/** 本机独立管理的智能体包摘要。 */
export interface LocalAgentEntry {
  readonly code: string
  readonly name: string
  readonly description: string
  readonly version: string
}

async function request(path: string, method = 'GET'): Promise<Response> {
  const response = await fetch(`${BASE}${path}`, { method, headers: {
    authorization: `Bearer ${localStorage.getItem('workbench-client-token') ?? ''}`,
    'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
  } })
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => undefined)
    const message = typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : undefined
    throw new Error(typeof message === 'string' ? message : `智能体请求失败（HTTP ${response.status}）`)
  }
  return response
}

async function list<T>(path: string, valid: (row: unknown) => row is T): Promise<T[]> {
  const body: unknown = await (await request(path)).json()
  const data = typeof body === 'object' && body !== null ? (body as { data?: unknown }).data : undefined
  if (!Array.isArray(data)) throw new Error('智能体列表响应格式不正确')
  return data.filter(valid)
}

function isRemote(row: unknown): row is RemoteAgentEntry {
  return typeof row === 'object' && row !== null && typeof (row as { code?: unknown }).code === 'string'
    && typeof (row as { name?: unknown }).name === 'string'
}

function isLocal(row: unknown): row is LocalAgentEntry {
  return isRemote(row) && typeof (row as { version?: unknown }).version === 'string'
}

/** 读取后台智能体目录。 */
export function fetchRemoteAgents(): Promise<RemoteAgentEntry[]> { return list('', isRemote) }

/** 读取本机独立管理的智能体包。 */
export function fetchLocalAgents(): Promise<LocalAgentEntry[]> { return list('/local', isLocal) }

/** 下载后台智能体版本包到浏览器。 */
export async function downloadRemoteAgent(code: string, version: string): Promise<void> {
  const response = await request(`/${encodeURIComponent(code)}/${encodeURIComponent(version)}/download`)
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = `${code}-${version}.zip`
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** 上传本机独立管理的智能体包。 */
export async function uploadLocalAgent(code: string): Promise<void> {
  await request(`/local/${encodeURIComponent(code)}`, 'POST')
}

/** 打包并上传宿主已注册的智能体预设。 */
export async function uploadPresetAgent(id: string): Promise<void> {
  await request(`/presets/${encodeURIComponent(id)}`, 'POST')
}

/** 卸载本机独立管理的智能体包。 */
export async function uninstallLocalAgent(code: string): Promise<void> {
  await request(`/local/${encodeURIComponent(code)}`, 'DELETE')
}
