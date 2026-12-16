/** 航宇主对话会话身份绑定；不渲染界面，只负责当前会话的员工授权续租。 */
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { useHangyuSessionBinding } from './session-binding.ts'

/** 在原生主对话打开或切换会话时绑定员工身份，供待办等受保护工具读取当前员工数据。 */
export function ConversationSessionBinding({ sessionId, useSession }: PropsRuntime<'conversation.input.overlay'>) {
  const active = useSession(session => session.openState === 'open' && session.subagent === null && !session.removed)
  useHangyuSessionBinding(sessionId, active)
  return null
}
