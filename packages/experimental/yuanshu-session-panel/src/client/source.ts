/** 数据接入层：订阅已有客户端会话和投影；不读取凭据，不发起额外后台请求。 */
import type { ISessions, SessionListState, SessionSnapshot } from '@deepseek-ai/dsh-api-session-controller/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { defaultSessionPanelText, type SessionPanelText } from './locales.ts'

/** 独立数据订阅面，组件仅观察当前会话及目录。 */
export interface PanelSources {
  readonly session: ObservableSnapshot<SessionSnapshot>
  readonly catalog: ObservableSnapshot<SessionListState>
  readonly todos: ObservableSnapshot<unknown>
  readonly model: ObservableSnapshot<unknown>
  readonly pressure: ObservableSnapshot<unknown>
}

/**
 * 绑定宿主已打开的会话，不创建会话或触发历史翻页。
 * @param sessions - 宿主会话服务。
 * @param sessionId - 当前右栏所属会话。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 面板数据订阅面。
 */
export function panelSources(
  sessions: ISessions, sessionId: SessionId, t: SessionPanelText = defaultSessionPanelText,
): PanelSources {
  const binding = sessions.binding(sessionId)
  if (!binding) throw new Error(t('panel.sessionMissing'))
  return {
    session: binding.session, catalog: sessions.list,
    todos: binding.session.projections.faceOf('todos'),
    model: binding.session.projections.faceOf('modelSelection'),
    pressure: binding.session.projections.faceOf('contextPressure'),
  }
}
