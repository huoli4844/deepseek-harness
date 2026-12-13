/** 开场问题的展示选择规则；只依赖输入与会话快照，不依赖 React 或网络。 */
import type { SessionSnapshot } from '@deepseek-ai/dsh-api-session-controller/client'
import type { InputState } from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { ConversationStarterGroup } from './model.ts'

/**
 * 空白且尚未编辑的主会话才展示开场建议。
 * @param session - 当前会话状态。
 * @param input - 当前会话的草稿与附件状态。
 * @returns 是否应显示默认场景问题。
 */
export function visibleConversationStarters(session: SessionSnapshot, input: InputState): boolean {
  return session.blank
    && !session.promptAttempted
    && !session.running
    && !session.removed
    && session.subagent === null
    && input.draft.trim() === ''
    && input.attachmentIds.length === 0
}

/**
 * 保留有内容的分组，避免静态或后续动态来源的空分组占位。
 * @param groups - 来源给出的分组。
 * @returns 可见分组。
 */
export function nonemptyConversationStarterGroups(
  groups: readonly ConversationStarterGroup[],
): readonly ConversationStarterGroup[] {
  return groups.filter(group => group.starters.length > 0)
}
