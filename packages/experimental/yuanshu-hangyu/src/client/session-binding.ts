/** 航宇会话身份绑定：把当前对话交给宿主认证，供航宇待办等受保护工具按员工读取数据。 */
import { useEffect } from 'react'
import { bindAssistantSession, hasEnterpriseLogin } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 宿主待办身份租约有效 120 秒；在过期前提前续租。 */
const RENEW_INTERVAL_MS = 45_000

/** 绑定当前会话到登录员工；身份服务暂不可用时保持普通问答可用。 */
export async function bindHangyuAssistantSession(sessionId: string): Promise<void> {
  if (!hasEnterpriseLogin()) return
  try {
    await bindAssistantSession(sessionId, AbortSignal.timeout(8_000))
  } catch {
    // 登录失效或宿主接口暂不可用时，下一轮自动续租会重试；不阻塞普通对话。
  }
}

/** 会话处于活动状态期间立即绑定并定时续租，切换会话或隐藏面板时停止旧会话续租。 */
export function useHangyuSessionBinding(sessionId: string | undefined, active: boolean): void {
  useEffect(() => {
    if (!active || sessionId === undefined || sessionId === '') return
    let stopped = false
    const renew = () => { if (!stopped) void bindHangyuAssistantSession(sessionId) }
    renew()
    const timer = setInterval(renew, RENEW_INTERVAL_MS)
    const visible = () => { if (document.visibilityState === 'visible') renew() }
    document.addEventListener('visibilitychange', visible)
    return () => {
      stopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [active, sessionId])
}
