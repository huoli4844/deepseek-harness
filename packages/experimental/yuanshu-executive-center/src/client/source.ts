/**
 * 经营工作台数据层：通过宿主同源只读代理读取授权数据。
 *
 * 本模块是唯一知道接口路径、鉴权头和 localStorage 的位置，不依赖 React，
 * 不包含展示文案；任何单个来源失败只降级对应区域，不补零、不伪造数据。
 */
import type { ExecutiveSnapshot, ExecutiveSource, LoadResult, RawApprovals } from './model.ts'
import { parseApprovalTasks, parseAssistant, parseFinance, parseHomeRows, parseProjectOperations } from './parse-home.ts'
import { parseExecutiveProfile, parseOperatingOverview } from './parse-business.ts'

/** 同源数据请求所需的最小响应结构。 */
export interface ExecutiveFetchResponse {
  readonly ok: boolean
  readonly status: number
  json(): Promise<unknown>
}

/** 同源数据请求所需的最小请求参数。 */
export interface ExecutiveFetchInit {
  readonly headers: Readonly<Record<string, string>>
  readonly signal: AbortSignal
  readonly cache: 'no-store'
}

/** 可注入的 fetch 契约，便于测试替换而不访问网络。 */
export type ExecutiveFetch = (input: string, init: ExecutiveFetchInit) => Promise<ExecutiveFetchResponse>

/** 数据层创建参数。 */
export interface ExecutiveSourceOptions {
  readonly fetch?: ExecutiveFetch | undefined
  readonly storage?: Pick<Storage, 'getItem'> | undefined
}

/** 宿主只读代理路径。 */
const ROUTES = {
  profile: '/yuanshu-workbench/identity/profile',
  dashboard: '/yuanshu-workbench/home?section=dashboard',
  priorities: '/yuanshu-workbench/home?section=priorities',
  assistant: '/yuanshu-workbench/home?section=assistant',
  projectOperations: '/yuanshu-workbench/home?section=project-operations',
  finance: '/yuanshu-workbench/header-metrics?section=finance',
  overview: '/yuanshu-workbench/business-analysis',
} as const

function dataQueryUrl(path: string): string {
  return `/yuanshu-workbench/data-query?${new URLSearchParams({
    path, page: '1', page_size: '50', limit: '50',
  }).toString()}`
}

const APPROVAL_PATHS = [
  ['/api/v1/dag/approval-tasks', 'approval'],
  ['/api/v1/dag/human-tasks', 'human'],
] as const

type RequestOutcome =
  | { readonly state: 'ok'; readonly body: unknown }
  | { readonly state: 'denied' }
  | { readonly state: 'failure' }

/** 默认 fetch 适配；只在浏览器运行时解析全局 fetch。 */
const defaultFetch: ExecutiveFetch = (input, init) => fetch(input, {
  headers: { ...init.headers },
  signal: init.signal,
  cache: init.cache,
})

/** 读取当前登录令牌与租户；缺任一项时所有来源保持受限。 */
function readAuth(storage: Pick<Storage, 'getItem'> | undefined): Record<string, string> | undefined {
  const token = storage?.getItem('workbench-client-token') ?? ''
  const tenant = storage?.getItem('yuanshu-active-tenant') ?? ''
  if (token.trim() === '' || tenant.trim() === '') return undefined
  return { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant }
}

/** 读取单个同源 GET；401/403 归为权限受限，其余非 2xx 与异常归为失败。 */
async function requestJson(
  fetchImpl: ExecutiveFetch,
  url: string,
  headers: Readonly<Record<string, string>>,
  signal: AbortSignal,
): Promise<RequestOutcome> {
  try {
    const response = await fetchImpl(url, { headers, signal, cache: 'no-store' })
    if (response.status === 401 || response.status === 403) return { state: 'denied' }
    if (!response.ok) return { state: 'failure' }
    const body: unknown = await response.json()
    return { state: 'ok', body }
  } catch (error) {
    if (signal.aborted) throw error
    console.error('[yuanshu] executive source request failed', url, error instanceof Error ? error.name : 'unknown error')
    return { state: 'failure' }
  }
}

/** 读取并解析单个来源。 */
async function readSource<T>(
  fetchImpl: ExecutiveFetch,
  url: string,
  headers: Readonly<Record<string, string>>,
  signal: AbortSignal,
  parse: (body: unknown) => T | undefined,
): Promise<LoadResult<T>> {
  const outcome = await requestJson(fetchImpl, url, headers, signal)
  if (outcome.state !== 'ok') return outcome
  const parsed = parse(outcome.body)
  return parsed === undefined ? { state: 'failure' } : { state: 'ready', data: parsed }
}

/** 未登录或缺少租户上下文时的全受限快照。 */
function deniedSnapshot(): ExecutiveSnapshot {
  const denied = <T>(): LoadResult<T> => ({ state: 'denied' })
  return {
    profile: denied(),
    briefing: denied(),
    decisions: denied(),
    assistant: denied(),
    projectOperations: denied(),
    finance: denied(),
    overview: denied(),
    approvals: denied(),
    loadedAt: Date.now(),
  }
}

/** 合并两个 DAG 只读任务来源，任一侧可用即可展示，双方均受限时保持受限。 */
async function readApprovals(
  fetchImpl: ExecutiveFetch,
  headers: Readonly<Record<string, string>>,
  signal: AbortSignal,
): Promise<LoadResult<RawApprovals>> {
  const outcomes = await Promise.all(APPROVAL_PATHS.map(([path, kind]) =>
    readSource(fetchImpl, dataQueryUrl(path), headers, signal, body => parseApprovalTasks(body, kind))))
  const ready = outcomes.filter((outcome): outcome is Extract<typeof outcome, { state: 'ready' }> => outcome.state === 'ready')
  if (ready.length === 0) {
    return outcomes.every(outcome => outcome.state === 'denied') ? { state: 'denied' } : { state: 'failure' }
  }
  return { state: 'ready', data: { items: ready.flatMap(outcome => outcome.data.items) } }
}

/**
 * 创建审批任务只读数据源：仅读取未完成的 DAG 审批任务与人工任务。
 * @param options - 可替换的 fetch 与 localStorage 读取器。
 * @returns 返回当前员工可见的审批任务或受限、失败状态。
 */
export function createExecutiveApprovalsSource(
  options: ExecutiveSourceOptions = {},
): (signal: AbortSignal) => Promise<LoadResult<RawApprovals>> {
  const fetchImpl = options.fetch ?? defaultFetch
  const storage = options.storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage)
  return async (signal: AbortSignal): Promise<LoadResult<RawApprovals>> => {
    const headers = readAuth(storage)
    if (headers === undefined) return { state: 'denied' }
    return await readApprovals(fetchImpl, headers, signal)
  }
}

/**
 * 创建线上数据源；各来源并行读取并独立降级。
 * @param options - 可替换的 fetch 与 localStorage 读取器。
 * @returns 返回当前员工授权的经营工作台快照。
 */
export function createLiveExecutiveSource(options: ExecutiveSourceOptions = {}): ExecutiveSource {
  const fetchImpl = options.fetch ?? defaultFetch
  const storage = options.storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage)
  return {
    async load(signal: AbortSignal): Promise<ExecutiveSnapshot> {
      const headers = readAuth(storage)
      if (headers === undefined) return deniedSnapshot()
      const read = <T>(url: string, parse: (body: unknown) => T | undefined) =>
        readSource(fetchImpl, url, headers, signal, parse)
      const [profile, briefing, decisions, assistant, projectOperations, finance, overview, approvals] = await Promise.all([
        read(ROUTES.profile, parseExecutiveProfile),
        read(ROUTES.dashboard, parseHomeRows),
        read(ROUTES.priorities, parseHomeRows),
        read(ROUTES.assistant, parseAssistant),
        read(ROUTES.projectOperations, parseProjectOperations),
        read(ROUTES.finance, parseFinance),
        read(ROUTES.overview, parseOperatingOverview),
        readApprovals(fetchImpl, headers, signal),
      ])
      signal.throwIfAborted()
      return {
        profile,
        briefing,
        decisions,
        assistant,
        projectOperations,
        finance,
        overview,
        approvals,
        loadedAt: Date.now(),
      }
    },
  }
}
