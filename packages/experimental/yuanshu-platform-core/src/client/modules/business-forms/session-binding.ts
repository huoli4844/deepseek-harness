/** 会话绑定协调：同一会话的租约失效只触发一次绑定，所有等待请求共享结果。 */

/** 实际绑定实现；由数据层注入，避免协调器依赖具体请求实现。 */
type SessionBinder = (session: string, signal: AbortSignal) => Promise<string | undefined>

/** 绑定超时时间，避免共享绑定永久挂起。 */
const BIND_TIMEOUT_MS = 8000

let binder: SessionBinder | undefined
const flights = new Map<string, Promise<string | undefined>>()

/**
 * 注入底层绑定函数。
 * @param next - 调用宿主绑定接口并返回账号标识的函数。
 */
export function configureSessionBinder(next: SessionBinder): void {
  binder = next
}

/**
 * 为会话发起或复用当前进行中的绑定。
 * @param session - 会话标识。
 * @param signal - 调用方的取消信号；只取消本次等待，不取消共享绑定。
 * @returns 绑定完成后的账号标识。
 */
export function ensureSessionBound(session: string, signal?: AbortSignal): Promise<string | undefined> {
  let flight = flights.get(session)
  if (flight === undefined) {
    const bind = binder
    if (bind === undefined) return Promise.reject(new Error('Session binder unavailable'))
    const controller = new AbortController()
    const timer = setTimeout(() => { controller.abort() }, BIND_TIMEOUT_MS)
    const operation = (() => {
      try { return Promise.resolve(bind(session, controller.signal)) } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error(String(error)))
      }
    })()
    flight = operation.finally(() => {
      clearTimeout(timer)
      if (flights.get(session) === flight) flights.delete(session)
    })
    flights.set(session, flight)
  }
  return waitFor(flight, signal)
}

/** 按调用方信号等待共享绑定结果；取消只影响当前等待者。 */
function waitFor(flight: Promise<string | undefined>, signal?: AbortSignal): Promise<string | undefined> {
  if (signal === undefined) return flight
  if (signal.aborted) return Promise.reject(abortError())
  return new Promise((resolve, reject) => {
    const onAbort = (): void => {
      signal.removeEventListener('abort', onAbort)
      reject(abortError())
    }
    signal.addEventListener('abort', onAbort, { once: true })
    flight.then((value) => {
      signal.removeEventListener('abort', onAbort)
      resolve(value)
    }, (error: unknown) => {
      signal.removeEventListener('abort', onAbort)
      reject(error instanceof Error ? error : new Error(String(error)))
    })
  })
}

function abortError(): Error {
  const error = new Error('Aborted')
  error.name = 'AbortError'
  return error
}

/** 清除全部进行中的绑定记录；账号切换后由页面刷新自然重置，测试也可显式调用。 */
export function resetSessionBindings(): void {
  flights.clear()
}
