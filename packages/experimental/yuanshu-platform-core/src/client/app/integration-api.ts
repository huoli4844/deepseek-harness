/** 数据同步弹窗的数据层：同源读取后台接入状态并触发单项测试。 */

const STATUS_PATH = '/yuanshu-workbench/integration-status'
const TEST_PATH = '/yuanshu-workbench/integration-status/test'
const PROBE_PATH = '/yuanshu-workbench/integration-status/probe'

/** 需要独立测试的接入项。 */
export type IntegrationTarget = 'knowledge' | 'api'
/** 连接检测包含本地数据库；目录详情仅用于远端两种能力。 */
export type IntegrationTestTarget = IntegrationTarget | 'database'

/** 宿主返回的接入状态快照。 */
export interface IntegrationSnapshot {
  readonly feishu?: { readonly state: string; readonly status: string; readonly detail: string | null }

  readonly knowledge: {
    readonly connected: boolean
    readonly state: string
    readonly tools: number | null
    readonly checkedAt: string | null
    readonly errorCode: string | null
    readonly error: string | null
  }
  readonly api: {
    readonly connected: boolean
    readonly paths: number | null
    readonly operations: number | null
    readonly checkedAt: string | null
    readonly errorCode: string | null
    readonly error: string | null
  }
  readonly database?: {
    readonly connected: boolean
    readonly checkedAt: string | null
    readonly state: 'connected' | 'failed' | 'not-ready'
  }
  readonly message: { readonly connected: boolean }
}

function headers(json: boolean): Record<string, string> {
  return {
    authorization: `Bearer ${localStorage.getItem('workbench-client-token') ?? ''}`,
    'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
    accept: 'application/json',
    ...(json ? { 'content-type': 'application/json' } : {}),
  }
}

async function readSnapshot(response: Response): Promise<IntegrationSnapshot> {
  if (!response.ok) throw new Error(`integration ${String(response.status)}`)
  return await response.json() as IntegrationSnapshot
}

/** 读取当前接入状态；过期时由宿主自动重新检测。 */
export async function fetchIntegrationStatus(): Promise<IntegrationSnapshot> {
  return readSnapshot(await fetch(STATUS_PATH, { headers: headers(false) }))
}

/** 触发一项接入测试：knowledge 读取当前 MCP 状态，api 检查后台连通性，database 检查实际能力库连接。 */
export async function testIntegration(target: IntegrationTestTarget, sync = false): Promise<IntegrationSnapshot> {
  return readSnapshot(await fetch(sync ? STATUS_PATH + '/sync' : TEST_PATH, {
    method: 'POST', headers: headers(true), body: JSON.stringify({ target }),
  }))
}

/** 定时主动探测知识库目录与后台 HTTP 连通性。 */
export async function probeIntegration(): Promise<IntegrationSnapshot> {
  return readSnapshot(await fetch(PROBE_PATH, { method: 'POST', headers: headers(false) }))
}

/** 详情列表中的 MCP 工具或 HTTP 操作。 */
export interface CatalogItem {
  readonly name?: string
  readonly summary: string
  readonly method?: string
  readonly path?: string
  readonly operationId?: string
  readonly tag?: string
}

/** 已筛选的目录页。 */
export interface CatalogPage {
  readonly total: number
  readonly items: readonly CatalogItem[]
}

/** 目录或定义请求失败，携带状态码和宿主错误码供界面给出可操作提示。 */
export class CatalogRequestError extends Error {
  constructor(readonly status: number, readonly code: string | undefined) { super(`catalog ${String(status)}`) }
}

async function catalogFailure(response: Response): Promise<CatalogRequestError> {
  const data: unknown = await response.json().catch(() => null)
  const code = typeof data === 'object' && data !== null ? (data as { error?: unknown }).error : undefined
  return new CatalogRequestError(response.status, typeof code === 'string' ? code : undefined)
}

/** 按当前登录身份从宿主读取实时目录页，不把凭据传给后台详情内容。 */
export async function fetchIntegrationCatalog(target: IntegrationTarget, search: string, offset: number): Promise<CatalogPage> {
  const params = new URLSearchParams({ target, q: search, offset: String(offset) })
  const response = await fetch(`${STATUS_PATH}/catalog?${params}`, { headers: headers(false) })
  if (!response.ok) throw await catalogFailure(response)
  return await response.json() as CatalogPage
}

/** 读取单项正式定义，界面以分区和缩进格式展示。 */
export async function fetchIntegrationDefinition(target: IntegrationTarget, item: CatalogItem): Promise<Record<string, unknown>> {
  const params = new URLSearchParams({ target })
  if (target === 'knowledge') params.set('name', item.name ?? '')
  else { params.set('path', item.path ?? ''); params.set('method', item.method ?? '') }
  const response = await fetch(`${STATUS_PATH}/definition?${params}`, { headers: headers(false) })
  if (!response.ok) throw await catalogFailure(response)
  const data = await response.json() as { definition: Record<string, unknown> }
  return data.definition
}
