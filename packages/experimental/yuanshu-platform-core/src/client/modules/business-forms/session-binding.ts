/** 工作台会话身份绑定：让活跃企业会话持续持有已验证的员工租约，供权限与后台查询工具使用。 */
import { useEffect } from 'react'
import { ACCESS_TOKEN_REFRESHED_EVENT } from '../../token-refresh.ts'
import { bindAssistantSession } from './source.ts'

/** 宿主持有长期租约；定时续租既刷新绑定信息，也让普通对话持续保持最新员工身份。 */
const RENEW_INTERVAL_MS = 45_000
/** 定时检查间隔；页面隐藏时也按已登录状态继续续租，回到前台或重新聚焦时立即补一次。 */
const CHECK_INTERVAL_MS = 15_000
/** 绑定失败后的重试间隔，避免对暂时不可用的后台反复请求。 */
const RETRY_INTERVAL_MS = 30_000

/**
 * 会话活跃且企业已登录时绑定并续租当前员工会话；不轮询日报表单，也不阻塞输入区。
 * @param sessionId - 当前工作台会话标识。
 * @param enabled - 会话活跃、属于企业工作台且存在企业登录态时为 true。
 */
export function useAssistantSessionBinding(sessionId: string, enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let renewedAt = 0
    let retryAt = 0
    let pending = false
    const renew = async (): Promise<void> => {
      const now = Date.now()
      if (pending || controller.signal.aborted || now < retryAt || now - renewedAt < RENEW_INTERVAL_MS) return
      pending = true
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])
        await bindAssistantSession(sessionId, signal, undefined, true)
        renewedAt = Date.now()
        retryAt = 0
      } catch (error) {
        retryAt = Date.now() + RETRY_INTERVAL_MS
        // 绑定失败保持未绑定，等待后续检查重试；需要租约的工具会按未绑定拒绝。
        void error
      } finally {
        pending = false
      }
    }
    const refresh = (): void => { renewedAt = 0; retryAt = 0; void renew() }
    const check = (): void => { void renew() }
    void renew()
    const timer = setInterval(check, CHECK_INTERVAL_MS)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    window.addEventListener(ACCESS_TOKEN_REFRESHED_EVENT, refresh)
    return () => {
      controller.abort()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      window.removeEventListener(ACCESS_TOKEN_REFRESHED_EVENT, refresh)
    }
  }, [enabled, sessionId])
}
