/**
 * 工作台日程数据层：经宿主同源只读代理读取里程碑与风险任务投影。
 *
 * 本模块是插件内唯一读取 localStorage 与发起网络请求的位置，不依赖 React，
 * 不包含展示文案，也不提供任何写接口。
 */
import type {
  SectionLoadResult,
  WorkbenchCalendarLoadResult,
  WorkbenchCalendarSnapshot,
  WorkbenchCalendarSource,
} from './model.ts'
import { parseAssistantItems, parseCalendarRows } from './parse-home.ts'

/** 同源数据请求所需的最小响应结构。 */
export interface CalendarFetchResponse {
  readonly ok: boolean
  readonly status: number
  json(): Promise<unknown>
}

/** 同源数据请求所需的最小请求参数。 */
export interface CalendarFetchInit {
  readonly headers: Readonly<Record<string, string>>
  readonly signal: AbortSignal
  readonly cache: 'no-store'
}

/** 可注入的 fetch 契约，便于测试替换而不访问网络。 */
export type CalendarFetch = (input: string, init: CalendarFetchInit) => Promise<CalendarFetchResponse>

/** 数据源创建参数。 */
export interface WorkbenchCalendarSourceOptions {
  readonly fetch?: CalendarFetch | undefined
  readonly storage?: Pick<Storage, 'getItem'> | undefined
}

/** 宿主岗位工作台投影路径；两个分区均只读。 */
const ROUTES = {
  calendar: '/yuanshu-workbench/home?section=calendar',
  assistant: '/yuanshu-workbench/home?section=assistant',
} as const

/** 默认 fetch 适配；只在调用时解析全局 fetch，避免模块加载阶段依赖浏览器环境。 */
const defaultFetch: CalendarFetch = (input, init) => fetch(input, {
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

/** 请求结束后令牌与租户均未改变时返回 true；用于丢弃切换身份后的迟到响应。 */
function identityUnchanged(storage: Pick<Storage, 'getItem'> | undefined, auth: AuthContext): boolean {
  return (storage?.getItem('workbench-client-token') ?? '') === auth.token
    && (storage?.getItem('yuanshu-active-tenant') ?? '') === auth.tenant
}

/** 将权限相关状态码映射为失败状态；其余非成功状态由调用方归为读取失败。 */
function statusState(status: number): 'login-required' | 'denied' | undefined {
  if (status === 401) return 'login-required'
  if (status === 403 || status === 424) return 'denied'
  return undefined
}

/** 读取单个分区并解析；取消异常向上传递，其余失败按真实状态降级。 */
async function readSection<T>(
  fetchImpl: CalendarFetch,
  storage: Pick<Storage, 'getItem'> | undefined,
  auth: AuthContext,
  path: string,
  parse: (body: unknown) => T | undefined,
  signal: AbortSignal,
  label: string,
): Promise<SectionLoadResult<T>> {
  signal.throwIfAborted()
  let response: CalendarFetchResponse
  try {
    response = await fetchImpl(path, { headers: auth.headers, signal, cache: 'no-store' })
  } catch (error) {
    if (signal.aborted) throw error
    if (identityUnchanged(storage, auth)) {
      console.error(`[yuanshu] engineering calendar ${label} request failed`, error instanceof Error ? error.name : 'unknown error')
    }
    return { state: 'failure' }
  }
  signal.throwIfAborted()
  if (!response.ok) {
    const state = statusState(response.status)
    return state === undefined ? { state: 'failure' } : { state }
  }
  let body: unknown
  try {
    body = await response.json()
  } catch (error) {
    if (signal.aborted) throw error
    if (identityUnchanged(storage, auth)) {
      console.error(`[yuanshu] engineering calendar ${label} parse failed`, error instanceof Error ? error.name : 'unknown error')
    }
    return { state: 'failure' }
  }
  signal.throwIfAborted()
  const data = parse(body)
  return data === undefined ? { state: 'failure' } : { state: 'ready', data }
}

/**
 * 创建线上工作台日程数据源。
 * @param options - 可替换的 fetch 与 localStorage 读取器。
 * @returns 读取当前员工里程碑与风险任务投影的只读数据源。
 */
export function createLiveWorkbenchCalendarSource(options: WorkbenchCalendarSourceOptions = {}): WorkbenchCalendarSource {
  const fetchImpl = options.fetch ?? defaultFetch
  const storage = options.storage ?? (typeof localStorage === 'undefined' ? undefined : localStorage)
  return {
    async load(signal: AbortSignal): Promise<WorkbenchCalendarLoadResult> {
      const auth = readAuth(storage)
      if (auth === undefined) return { state: 'login-required' }
      signal.throwIfAborted()
      const [calendar, assistant] = await Promise.all([
        readSection(
          fetchImpl, storage, auth, ROUTES.calendar, parseCalendarRows, signal, 'calendar rows',
        ),
        readSection(
          fetchImpl, storage, auth, ROUTES.assistant, parseAssistantItems, signal, 'assistant items',
        ),
      ])
      signal.throwIfAborted()
      // 请求期间切换账号或租户时丢弃整份快照，避免回显上一个身份的数据。
      if (!identityUnchanged(storage, auth)) return { state: 'stale' }
      const snapshot: WorkbenchCalendarSnapshot = { calendar, assistant }
      return { state: 'ready', snapshot }
    },
  }
}
