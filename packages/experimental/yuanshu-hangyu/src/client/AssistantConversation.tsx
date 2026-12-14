/** 航宇会话展示适配；复用原生会话输入、流式结果与工具，不实现聊天后端。 */
import { Fragment, createElement } from 'react'
import type { PropsRuntime, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ConversationViewsProps } from '@deepseek-ai/dsh-client-ui-conversation/client'

/** 固定为标准聊天视图，避免在航宇窗口中重复显示原生页签。 */
function FixedConversationView(props: ConversationViewsProps) {
  return createElement(Fragment, null, props.renderSlot('conversation.session', { view: 'chat' }))
}

/** 渲染原生对话；工作区由外层选择器及会话归属确定。 */
export function AssistantConversation(props: PropsRuntime<'yuanshu.hangyu.conversation'> & PropsRenderFactories) {
  return props.renderFactorySlot('conversation.content', {
    variant: 'embedded', phase: 'active', hero: false,
    onWorkspaceSelected: () => Promise.resolve(),
  }, { slots: { views: FixedConversationView } })
}
