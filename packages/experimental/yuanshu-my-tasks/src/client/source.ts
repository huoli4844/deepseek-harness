/**
 * 任务与待办数据层：经宿主同源只读代理读取岗位工作台投影。
 *
 * 本模块是插件内唯一读取 localStorage 与发起网络请求的位置，不依赖 React，
 * 不包含展示文案，也不提供任何写接口。
 */
import type { WorkbenchTasksLoadResult, WorkbenchTasksSource } from './model.ts'
import { parseWorkbenchHome } from './parse-home.ts'

/** 同源数据请求所需的最小响应结构。 */
export interface TasksFetchResponse {
  readonly ok: boolean
  readonly status: number
  json(): Promise<unknown>
}

/** 同源数据请求所需的最小请求参数。 */
export interface TasksFetchInit {
  readonly headers: Readonly<Record<string, string>>
  readonly signal: AbortSignal
  readonly cache: 'no-store'
}

/** 可注入的 fetch 契约，便于测试替换而不访问网络。 */
export type TasksFetch = (input: string, init: TasksFetchInit) => Promise<TasksFetchResponse>

/** 数据源创建参数。 */
export interface TasksSourceOptions {
  readonly fetch?: TasksFetch | undefined
  readonly storage?: Pick<Storage, 'getItem'> | undefined
}

/** 宿主岗位工作台只读投影路径。 */
const HOME_ASSISTANT_PATH = '/yuanshu-workbench/home?section=assistant'

/** 默认 fetch 适配；只在调用时解析全局 fetch，避免模块加载阶段依赖浏览器环境。 */
const defaultFetch: TasksFetch = (input, init) => fetch(input, {
  headers: { ...init.headers },
  signal: init.signal,
  cache: init.cache,
})

interface AuthContext {
  readonly token: string
  readonly tenant: string
  readonly headers: Readonly<Record<string, string>>
}

/** 读取当前登录令牌与租户；缺任一项时返回 undefined。 */
function readAuth(storage: Pick<Storage, 'getItem'> | undefined): AuthContext | undefined {
  const token = storage?.getItem('workbench-client-token') ?? ''
  const tenant = storage?.getItem('yuanshu-active-tenant') ?? ''
  if (token.trim() === '' || tenant.trim() === '') return undefined
  return { token, tenant, headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant } }
}

/** 请求结束前令牌与租户未改变时返回 true；用于丢弃切换身份后的迟到响应。 */
function identityUnchanged(storage: Pick<Storage, 'getItem'> | undefined, auth: AuthContext): boolean {
  return (storage?.getItem('workbench-client-token') ?? '') === auth.token
    && (storage?.getItem('yuanshu-active-tenant') ?? '') === auth.tenant
}

/** 将权限相关状态码映射为读取结果；其余状态由调用方按读取失败处理。 */
function statusResult(status: number): WorkbenchTasksLoadResult | undefined {
  if (status === 401) return { state: 'login-required' }
  if (status === 403 || status === 424) return { state: 'denied' }
  return undefined
}

/**
 * 创建线上数据源。
 * @param options - 可替换的 fetch 与 localStorage 读取器。
 * @returns 读取当前员工岗位工作台投影的数据源。
 */
export function createLiveWorkbenchTasksSource(options: TasksSourceOptions = {}): WorkbenchTasksSource {
  const fetchImpl = options.fetch ?? defaultFetch
  const storage = options.storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage)
  return {
    async load(signal: AbortSignal): Promise<WorkbenchTasksLoadResult> {
      const auth = readAuth(storage)
      if (auth === undefined) return { state: 'login-required' }
      signal.throwIfAborted()
      let response: TasksFetchResponse
      try {
        response = await fetchImpl(HOME_ASSISTANT_PATH, { headers: auth.headers, signal, cache: 'no-store' })
      } catch (error) {
        if (signal.aborted) throw error
        if (!identityUnchanged(storage, auth)) return { state: 'stale' }
        console.error('[yuanshu] my tasks source request failed', error instanceof Error ? error.name : 'unknown error')
        return { state: 'failure' }
      }
      signal.throwIfAborted()
      if (!identityUnchanged(storage, auth)) return { state: 'stale' }
      if (!response.ok) return statusResult(response.status) ?? { state: 'failure' }
      let body: unknown
      try {
        body = await response.json()
      } catch (error) {
        if (signal.aborted) throw error
        if (!identityUnchanged(storage, auth)) return { state: 'stale' }
        console.error('[yuanshu] my tasks source parse failed', error instanceof Error ? error.name : 'unknown error')
        return { state: 'failure' }
      }
      signal.throwIfAborted()
      if (!identityUnchanged(storage, auth)) return { state: 'stale' }
      const snapshot = parseWorkbenchHome(body)
      return snapshot === undefined ? { state: 'failure' } : { state: 'ready', snapshot }
    },
  }
}
