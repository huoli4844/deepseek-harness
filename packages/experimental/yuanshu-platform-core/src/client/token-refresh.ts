/**
 * 云端访问令牌静默刷新：access_token 过期（云端 JWT 60 分钟）时用 refresh_token 轮换，
 * 并对元枢业务请求做一次安全重试。宿主路由原样转发 Bearer，因此刷新只需发生在客户端。
 *
 * 刷新走登录服务的同源代理 `/yuanshu-api/api/v1/refresh`（桌面端 dsh-app:// 源不在云端 CORS
 * 白名单内）。refresh_token 是轮换令牌：每次成功刷新都会同时换出新 access_token 和
 * refresh_token，两份都必须写回，旧值立即作废。
 */
import { recordRefreshedAccess, sameRefreshedAccess } from '@deepseek-ai/dsh-yuanshu-doclib/client'

export { sameRefreshedAccess }

/** 登录页与工作台共享的刷新令牌键。 */
export const REFRESH_TOKEN_KEY = 'workbench-refresh-token'
/** 与登录页 handoff 写入的访问令牌键保持一致。 */
const ACCESS_TOKEN_KEY = 'workbench-client-token'
/** 登录应用自身的令牌副本键；保持与登录页写入行为对齐。 */
const LEGACY_TOKEN_KEY = 'yuanshu-token'
/** 刷新接口的同源代理地址。 */
const REFRESH_PATH = '/yuanshu-api/api/v1/refresh'
/** 访问令牌轮换后通知宿主插件同步等凭证监听者。 */
export const ACCESS_TOKEN_REFRESHED_EVENT = 'yuanshu:access-token-refreshed'

/** 只有元枢业务面才需要刷新重试；DSH 会话自身的 401 不在此处理。 */
function isYuanshuRequest(url: string): boolean {
  const { pathname } = new URL(url, 'http://localhost')
  return pathname === REFRESH_PATH ? false : pathname.startsWith('/yuanshu-workbench/') || pathname.startsWith('/yuanshu-api/')
}

/** 仅对资料库同源列表读取续期。迟到的 401 复用同一登录已完成的轮换，切换账号或租户后放弃重试。 */
async function retryDoclibRead(original: typeof fetch, url: string, init: RequestInit | undefined, response: Response): Promise<Response> {
  if ((init?.method ?? 'GET').toUpperCase() !== 'GET' || init?.signal?.aborted) return response
  const headers = new Headers(init?.headers)
  const tenant = headers.get('X-Active-Tenant')
  const access = headers.get('authorization')?.match(/^Bearer (\S+)$/u)?.[1]
  if (!tenant || !access || !await isAccessTokenFailure(response, true)) return response
  const stillCurrent = () => !init?.signal?.aborted && tenant === localStorage.getItem('yuanshu-active-tenant')
    && sameRefreshedAccess(access, localStorage.getItem(ACCESS_TOKEN_KEY))
  if (!stillCurrent()) return response
  if (access === localStorage.getItem(ACCESS_TOKEN_KEY) && !await refreshAccessToken()) return response
  return stillCurrent() ? original(url, replayInit(init)) : response
}

/** 重试只允许可重复发送的请求体：流式或已消费的 Request 无法安全重放。 */
function retryable(input: RequestInfo | URL, init: RequestInit | undefined): boolean {
  if (input instanceof Request) return false
  const body = init?.body
  return body === undefined || body === null || typeof body === 'string'
    || body instanceof URLSearchParams || body instanceof Blob || body instanceof ArrayBuffer
    || body instanceof FormData
}

/**
 * 只有真正的访问令牌失效才触发轮换；宿主业务路由自身返回的会话 401 也可能
 * 使用 `{ data: null }` 或 `{ data: { error: 'access' } }`，轮换令牌无法修复且会打断并发请求。
 */
async function isAccessTokenFailure(response: Response, requireTokenCode = false): Promise<boolean> {
  try {
    const body: unknown = await response.clone().json()
    if (body === null || typeof body !== 'object') return false
    const record = body as Record<string, unknown>
    const errorCode = record.error_code
    if (requireTokenCode) return errorCode === 'AUTH_TOKEN_EXPIRED' || errorCode === 'AUTH_TOKEN_REVOKED' || errorCode === 'AUTH_TOKEN_INVALID'
    if (typeof errorCode === 'string' && errorCode.startsWith('AUTH_')) return true
    const message = typeof record.message === 'string' ? record.message.toLowerCase() : ''
    return record.code === 401 && (message.includes('token') || message.includes('unauthorized')
      || message.includes('未登录') || message.includes('过期') || message.includes('失效'))
  } catch {
    return false
  }
}

/** 重放前把 Authorization 换成刷新后的新令牌；原 init 携带的旧令牌必然仍过期。 */
function replayInit(init: RequestInit | undefined): RequestInit | undefined {
  const headers = new Headers(init?.headers)
  const access = localStorage.getItem(ACCESS_TOKEN_KEY)
  if (access !== null && access !== '') headers.set('authorization', `Bearer ${access}`)
  return { ...init, headers }
}

/** 读取请求实际携带的访问令牌，用于识别已轮换但仍返回 401 的在途请求。 */
function requestAccessToken(init: RequestInit | undefined): string | undefined {
  const authorization = new Headers(init?.headers).get('authorization')
  return authorization !== null && authorization.startsWith('Bearer ') ? authorization.slice(7) : undefined
}

let refreshInFlight: Promise<boolean> | undefined
/** 未经 token 刷新包装的原生 fetch，避免凭据轮换通知再次进入 401 刷新流程。 */
let unwrappedFetch: typeof fetch | undefined

/**
 * 用存储的 refresh_token 轮换新令牌。并发调用共享同一次请求（单飞）。
 * 刷新被明确拒绝（401/403）时清除存储的刷新令牌，避免反复撞击；网络失败不清除，留给下次重试。
 * @returns 是否成功换到新 access_token。
 */
export function refreshAccessToken(): Promise<boolean> {
  refreshInFlight ??= startRefresh()
  return refreshInFlight
}

/**
 * 单次刷新体。槽位清除必须比较 promise 身份后再置空：快速路径（无刷新令牌）会在
 * 赋值发生前同步完成，`finally` 直接置空会被随后的槽位赋值覆盖，永久污染单飞状态。
 */
function startRefresh(): Promise<boolean> {
  const attempt = (async () => {
    try {
      const refreshToken = localStorage.getItem(REFRESH_TOKEN_KEY)
      if (!refreshToken) return false
      const previousAccess = localStorage.getItem(ACCESS_TOKEN_KEY)
      const response = await fetch(REFRESH_PATH, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
        signal: AbortSignal.timeout(15_000),
      })
      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem(REFRESH_TOKEN_KEY)
        return false
      }
      if (!response.ok) return false
      const data: unknown = await response.json().catch(() => null)
      const envelope = data !== null && typeof data === 'object' ? data as Record<string, unknown> : undefined
      const payload = envelope && typeof envelope.data === 'object' && envelope.data !== null
        ? envelope.data as Record<string, unknown> : undefined
      const access = typeof payload?.access_token === 'string' && payload.access_token !== '' ? payload.access_token : undefined
      const rotated = typeof payload?.refresh_token === 'string' && payload.refresh_token !== '' ? payload.refresh_token : undefined
      if (!access || !rotated) return false
      if (localStorage.getItem(REFRESH_TOKEN_KEY) !== refreshToken
        || localStorage.getItem(ACCESS_TOKEN_KEY) !== previousAccess) return false
      localStorage.setItem(ACCESS_TOKEN_KEY, access)
      localStorage.setItem(LEGACY_TOKEN_KEY, access)
      localStorage.setItem(REFRESH_TOKEN_KEY, rotated)
      recordRefreshedAccess(previousAccess, access)
      if (previousAccess !== access && typeof window !== 'undefined') {
        window.dispatchEvent(new Event(ACCESS_TOKEN_REFRESHED_EVENT))
      }
      await rotateHostCredential(access)
      return true
    } catch {
      return false
    }
  })()
  void attempt.then(() => { if (refreshInFlight === attempt) refreshInFlight = undefined })
  return attempt
}

/** 令牌刷新成功后通知宿主更新同账号会话租约的凭据，不中断已有会话。 */
async function rotateHostCredential(access: string): Promise<void> {
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!tenant) return
  try {
    await (unwrappedFetch ?? fetch)('/yuanshu-workbench/assistant-session/credential', {
      method: 'POST',
      headers: { authorization: `Bearer ${access}`, 'X-Active-Tenant': tenant },
      credentials: 'same-origin',
    })
  } catch { /* 宿主不可达时保留新令牌，后续业务请求会按需重新绑定。 */ }
}

/**
 * 给 fetch 安装 401 刷新重试：元枢业务请求收到 401 且持有刷新令牌时，
 * 先单飞刷新再原样重放一次请求；刷新失败则返回原始 401 响应，由各数据层按登录失效处理。
 * 目标默认取全局对象：浏览器为 window，Node 测试环境无 localStorage 时不安装。
 * 资料库仅重试网盘、集合和文档列表的同源读取，要求后台明确返回访问令牌错误码。
 * @param target - 提供 fetch 的宿主，默认使用当前客户端全局对象。
 * @returns 恢复原 fetch 的清理函数；未安装时返回原样恢复的空操作。
 */
export function installTokenRefreshFetch(target?: { fetch: typeof fetch }): () => void {
  if (typeof localStorage === 'undefined' || typeof (target ?? globalThis).fetch !== 'function') return () => {}
  const host = (target ?? globalThis) as { fetch: typeof fetch } & Record<symbol, unknown>
  const marker = Symbol.for('yuanshu.token-refresh.installed')
  const original = host.fetch.bind(host)
  unwrappedFetch ??= original
  if (host[marker] === true) return () => {}
  host[marker] = true
  const refreshFetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> =>
    original(input, init).then(async (response) => {
      if (response.status !== 401 || !retryable(input, init)) return response
      if (typeof input === 'string' && /^\/yuanshu-doclib\/(?:drive\/entries|collections|documents)(?:\?|$)/u.test(input)) {
        return retryDoclibRead(original, input, init, response)
      }
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (!isYuanshuRequest(url)) return response
      if (!await isAccessTokenFailure(response)) return response
      // 若该请求用的令牌已被其他请求轮换，直接用当前令牌重放，避免再次刷新吊销在途令牌形成循环。
      const sent = requestAccessToken(init), current = localStorage.getItem(ACCESS_TOKEN_KEY)
      if (sent !== undefined && current !== null && sent !== current) {
        return sameRefreshedAccess(sent, current) ? original(input, replayInit(init)) : response
      }
      if (!await refreshAccessToken()) return response
      return original(input, replayInit(init))
    })
  host.fetch = refreshFetch
  // 卸载时恢复原 fetch；仅当槽位仍由本次安装占有时才恢复，避免覆盖后装者的实现。
  return () => {
    if (host.fetch !== refreshFetch) return
    host.fetch = original
    host[marker] = false
  }
}
