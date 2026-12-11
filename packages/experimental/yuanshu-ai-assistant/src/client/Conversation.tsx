/** 浮窗内的原生会话适配：沿用 Harness 输入、消息和 A2UI 插槽，不复制对话实现。 */
import type { PropsRuntime, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ConversationViewsProps } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { Fragment } from 'react'

const workspaceSelected = () => Promise.resolve()
function ChatView({ renderSlot }: ConversationViewsProps) {
  return <Fragment>{renderSlot('conversation.session', { view: 'chat' })}</Fragment>
}
/** 会话内容由原生 conversation.content 工厂提供，数据绑定由 SessionProvider 管理。 */
export function Conversation({ useSession, renderFactorySlot }: PropsRuntime<'yuanshu.ai.conversation'> & PropsRenderFactories) {
  const session = useSession(value => value)
  const hero = session.blank && !session.promptAttempted && !session.running
  return renderFactorySlot('conversation.content', {
    variant: 'embedded', phase: hero ? 'hero' : 'active', hero, onWorkspaceSelected: workspaceSelected,
  }, { slots: { views: ChatView } })
}
