/** 登录账号与租户变化监听：发现凭证被替换或租户变化时重新加载工作台，避免继续展示上一账号内容。 */
import { sameRefreshedAccess } from './token-refresh.ts'

/** 一次读取的登录凭证与当前租户快照。 */
export interface AccountAccessSnapshot {
  readonly token: string | null
  readonly tenant: string | null
}

/** 账号变化监听所需的环境依赖，便于在测试中注入。 */
export interface AccountChangeEnvironment {
  readonly readAccess: () => AccountAccessSnapshot
  readonly reload: () => void
  /** 订阅其他标签页或窗口引起的存储变化，返回取消订阅函数。 */
  readonly listenStorage: (listener: () => void) => () => void
  /** 订阅窗口重新获得焦点或页面恢复可见，返回取消订阅函数。 */
  readonly listenResume: (listener: () => void) => () => void
  /** 启动定时检查以发现当前页面内直接替换的凭证，返回停止函数。 */
  readonly startInterval: (listener: () => void, intervalMs: number) => () => void
}

/** 当前页面内直接替换凭证的检查间隔。 */
const CHECK_INTERVAL_MS = 1000

/**
 * 判断两次凭证快照之间是否发生了需要重载工作台的变化。
 * 静默刷新轮换出的后继令牌仍属同一登录，不视为变化。
 * @param previous - 上一次确认的快照。
 * @param current - 当前存储中的快照。
 * @returns 租户变化、退出登录或切换账号时返回 true。
 */
export function accessChanged(previous: AccountAccessSnapshot, current: AccountAccessSnapshot): boolean {
  if (previous.tenant !== current.tenant) return true
  if (previous.token === current.token) return false
  if (previous.token === null || current.token === null) return true
  return !sameRefreshedAccess(previous.token, current.token)
}

/**
 * 监听登录凭证与租户变化；检测到真实变化后重新加载一次工作台。
 * 首次触发后立即释放监听与定时器，避免重复重载。
 * @param environment - 浏览器环境依赖。
 * @returns 释放监听与定时器的函数。
 */
export function createAccountChangeWatch(environment: AccountChangeEnvironment): () => void {
  let previous = environment.readAccess()
  let disposed = false
  const cleanups: (() => void)[] = []

  const dispose = (): void => {
    if (disposed) return
    disposed = true
    for (const cleanup of cleanups.splice(0)) cleanup()
  }

  const check = (): void => {
    if (disposed) return
    const current = environment.readAccess()
    if (!accessChanged(previous, current)) {
      previous = current
      return
    }
    dispose()
    environment.reload()
  }

  const addCleanup = (cleanup: () => void): void => {
    if (disposed) cleanup()
    else cleanups.push(cleanup)
  }
  addCleanup(environment.listenStorage(check))
  addCleanup(environment.listenResume(check))
  addCleanup(environment.startInterval(check, CHECK_INTERVAL_MS))
  return dispose
}

/**
 * 在浏览器中安装账号变化监听；没有浏览器存储或窗口对象时返回空清理函数。
 * @returns 释放监听与定时器的函数。
 */
export function installAccountChangeWatch(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || typeof localStorage === 'undefined') {
    return () => {}
  }
  const readAccess = (): AccountAccessSnapshot => ({
    token: localStorage.getItem('workbench-client-token'),
    tenant: localStorage.getItem('yuanshu-active-tenant'),
  })
  return createAccountChangeWatch({
    readAccess,
    reload: () => { window.location.reload() },
    listenStorage: (listener) => {
      const onStorage = (event: StorageEvent): void => {
        // 整库清空或登录相关的键变化时才检查，其他业务缓存写入不触发。
        if (event.key === null || event.key === 'workbench-client-token' || event.key === 'yuanshu-active-tenant') listener()
      }
      window.addEventListener('storage', onStorage)
      return () => { window.removeEventListener('storage', onStorage) }
    },
    listenResume: (listener) => {
      const onResume = (): void => {
        if (document.visibilityState === 'visible') listener()
      }
      window.addEventListener('focus', onResume)
      window.addEventListener('pageshow', onResume)
      document.addEventListener('visibilitychange', onResume)
      return () => {
        window.removeEventListener('focus', onResume)
        window.removeEventListener('pageshow', onResume)
        document.removeEventListener('visibilitychange', onResume)
      }
    },
    startInterval: (listener, intervalMs) => {
      const timer = window.setInterval(listener, intervalMs)
      return () => { window.clearInterval(timer) }
    },
  })
}
