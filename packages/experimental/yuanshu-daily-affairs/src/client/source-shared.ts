/**
 * 公共中心数据层公共工具：同源 fetch、鉴权头、身份切换校验与失败降级。
 *
 * 本模块是三个页面数据源共用的唯一请求入口，不依赖 React，不包含展示文案；
 * 401/403 归为权限受限，身份在请求期间发生变化时丢弃旧响应，不显示旧身份数据。
 */
import type { LoadResult } from './model.ts'

/** 同源请求所需的最小响应结构。 */
export interface SourceFetchResponse {
  readonly ok: boolean
  readonly status: number
  json(): Promise<unknown>
}

/** 同源请求所需的最小请求参数。 */
export interface SourceFetchInit {
  readonly method?: string | undefined
  readonly headers: Readonly<Record<string, string>>
  readonly signal: AbortSignal
  readonly cache: 'no-store'
}

/** 可注入的 fetch 契约，便于测试替换而不访问网络。 */
export type SourceFetch = (input: string, init: SourceFetchInit) => Promise<SourceFetchResponse>

/** 数据层创建参数。 */
export interface SourceOptions {
  readonly fetch?: SourceFetch | undefined
  readonly storage?: Pick<Storage, 'getItem'> | undefined
}

/** 本次读取绑定的登录令牌与租户。 */
export interface AuthContext {
  readonly token: string
  readonly tenant: string
  readonly headers: Readonly<Record<string, string>>
}

/** 单个请求的读取结果。 */
export type RequestOutcome =
  | { readonly state: 'ok'; readonly body: unknown }
  | { readonly state: 'denied' }
  | { readonly state: 'failure' }

/** 默认 fetch 适配；只在浏览器运行时解析全局 fetch。 */
const defaultFetch: SourceFetch = (input, init) => fetch(input, {
  ...(init.method === undefined ? {} : { method: init.method }),
  headers: { ...init.headers },
  signal: init.signal,
  cache: init.cache,
})

/**
 * 读取当前登录令牌与租户；缺任一项时所有来源保持受限。
 * @param storage - localStorage 兼容读取器。
 * @returns 绑定本次请求的鉴权上下文。
 */
export function readAuth(storage: Pick<Storage, 'getItem'> | undefined): AuthContext | undefined {
  const token = storage?.getItem('workbench-client-token') ?? ''
  const tenant = storage?.getItem('yuanshu-active-tenant') ?? ''
  if (token.trim() === '' || tenant.trim() === '') return undefined
  return {
    token,
    tenant,
    headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
  }
}

/**
 * 判断请求发起后登录令牌与租户是否保持不变；切换账号或租户后旧响应必须丢弃。
 * @param storage - localStorage 兼容读取器。
 * @param auth - 发起请求时捕获的鉴权上下文。
 * @returns 仍为同一身份时返回 true。
 */
export function isAuthCurrent(storage: Pick<Storage, 'getItem'> | undefined, auth: AuthContext): boolean {
  if (storage === undefined) return false
  return storage.getItem('workbench-client-token') === auth.token
    && storage.getItem('yuanshu-active-tenant') === auth.tenant
}

/**
 * 解析运行时依赖：显式注入优先，其次浏览器 localStorage。
 * @param options - 数据源创建参数。
 * @returns fetch 实现与存储读取器。
 */
export function resolveSourceDeps(options: SourceOptions): {
  readonly fetchImpl: SourceFetch
  readonly storage: Pick<Storage, 'getItem'> | undefined
} {
  return {
    fetchImpl: options.fetch ?? defaultFetch,
    storage: options.storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage),
  }
}

/**
 * 读取单个同源请求；401/403 归为权限受限，其余非 2xx、解析异常与网络异常归为失败。
 * @param fetchImpl - fetch 实现。
 * @param url - 同源请求路径（可带查询参数）。
 * @param method - HTTP 方法。
 * @param headers - 请求头。
 * @param signal - 请求取消信号。
 * @param storage - 用于校验身份切换的存储读取器。
 * @param auth - 发起请求时捕获的鉴权上下文。
 * @returns 请求结果，不向上抛出业务异常。
 */
export async function requestJson(
  fetchImpl: SourceFetch,
  url: string,
  method: string,
  headers: Readonly<Record<string, string>>,
  signal: AbortSignal,
  storage: Pick<Storage, 'getItem'> | undefined,
  auth: AuthContext,
): Promise<RequestOutcome> {
  if (!isAuthCurrent(storage, auth)) return { state: 'denied' }
  try {
    const response = await fetchImpl(url, { method, headers, signal, cache: 'no-store' })
    if (response.status === 401 || response.status === 403) return { state: 'denied' }
    if (!response.ok) return { state: 'failure' }
    const body: unknown = await response.json()
    if (!isAuthCurrent(storage, auth)) return { state: 'denied' }
    return { state: 'ok', body }
  } catch (error) {
    if (signal.aborted) throw error
    console.error('[yuanshu] public center request failed', url, error instanceof Error ? error.name : 'unknown error')
    return { state: 'failure' }
  }
}

/**
 * 读取并解析单个来源；解析返回 undefined 时视为读取失败。
 * @param fetchImpl - fetch 实现。
 * @param url - 同源请求路径。
 * @param headers - 请求头。
 * @param signal - 请求取消信号。
 * @param storage - 用于校验身份切换的存储读取器。
 * @param auth - 发起请求时捕获的鉴权上下文。
 * @param parse - 响应解析函数。
 * @param method - HTTP 方法，默认 GET。
 * @returns 解析后的单项读取结果。
 */
export async function readSource<T>(
  fetchImpl: SourceFetch,
  url: string,
  headers: Readonly<Record<string, string>>,
  signal: AbortSignal,
  storage: Pick<Storage, 'getItem'> | undefined,
  auth: AuthContext,
  parse: (body: unknown) => T | undefined,
  method = 'GET',
): Promise<LoadResult<T>> {
  const outcome = await requestJson(fetchImpl, url, method, headers, signal, storage, auth)
  if (outcome.state !== 'ok') return outcome
  const parsed = parse(outcome.body)
  return parsed === undefined ? { state: 'failure' } : { state: 'ready', data: parsed }
}
