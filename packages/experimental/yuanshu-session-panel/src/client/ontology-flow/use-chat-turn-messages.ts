/** 读取当前会话对话快照并截取当前轮次文本的 Hook；供流程视图、图谱弹窗与节点提示复用。 */
import { useMemo } from 'react'
import type { ConversationSnapshot } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { SnapshotSelectorHook } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import { chatMentionMessages } from './mention-source.ts'
import { currentTurnMessages, type MentionMessage } from './mentions.ts'

const EMPTY_CONVERSATION: ConversationSnapshot = {
  views: { get: () => undefined, grouped: () => undefined },
  activeTargets: new Set(),
}
const EMPTY_CONVERSATION_HOOK: SnapshotSelectorHook<ConversationSnapshot> = selector =>
  selector(EMPTY_CONVERSATION)

/**
 * 订阅当前会话的对话文本并返回当前轮次消息；缺失会话 Hook 时返回空列表。
 * @param useConversation - 会话标准 Hook，省略时返回空轮次。
 * @returns 当前一轮的用户与助手文本消息。
 */
export function useChatTurnMessages(
  useConversation?: SnapshotSelectorHook<ConversationSnapshot>,
): readonly MentionMessage[] {
  const hook = useConversation ?? EMPTY_CONVERSATION_HOOK
  const chat = hook(snapshot => snapshot.views.get('chat'))
  const messages = useMemo(() => chatMentionMessages(chat), [chat])
  return useMemo(() => currentTurnMessages(messages), [messages])
}
