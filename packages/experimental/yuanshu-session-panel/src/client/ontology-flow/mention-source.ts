/** 对话快照文本提取：读取用户与助手的可见文本供节点匹配；不修改会话状态。 */
import type { ChatConversationViewNode, ChatSnapshot } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { MentionMessage } from './mentions.ts'

function blocksText(value: unknown, discriminator: 'type' | 'kind'): string {
  if (!Array.isArray(value)) return ''
  const blocks: readonly unknown[] = value
  const parts: string[] = []
  for (const raw of blocks) {
    if (typeof raw !== 'object' || raw === null) continue
    const block: object = raw
    if (discriminator === 'type') {
      if (!('type' in block) || block.type !== 'text') continue
    } else if (!('kind' in block) || block.kind !== 'text') continue
    if (!('text' in block) || typeof block.text !== 'string' || block.text.trim() === '') continue
    parts.push(block.text)
  }
  return parts.join('\n')
}

function nodeText(node: ChatConversationViewNode): {
  readonly role: MentionMessage['role']
  readonly text: string
  readonly turnStart?: boolean
} | undefined {
  if (node.kind === 'user' || node.kind === 'steering') {
    const data = node.data
    if (typeof data !== 'object' || data === null || !('content' in data)) return undefined
    const text = blocksText(data.content, 'type')
    return text === '' ? undefined : { role: 'user', text, turnStart: node.kind === 'user' }
  }
  if (node.kind === 'assistant-step') {
    const data = node.data
    if (typeof data !== 'object' || data === null || !('blocks' in data)) return undefined
    const text = blocksText(data.blocks, 'kind')
    return text === '' ? undefined : { role: 'assistant', text }
  }
  return undefined
}

/**
 * 从当前对话快照中提取用户与助手的文本消息。
 * @param chat - 对话目标的当前快照；尚未激活时为空。
 * @returns 按序号排列的文本消息。
 */
export function chatMentionMessages(chat: ChatSnapshot | undefined): readonly MentionMessage[] {
  if (chat === undefined) return []
  const messages: MentionMessage[] = []
  for (const node of chat.nodes.values()) {
    if (node.key === '' || typeof node.anchorSeq !== 'number') continue
    const extracted = nodeText(node)
    if (extracted === undefined) continue
    messages.push({
      key: node.key, seq: node.anchorSeq, role: extracted.role, text: extracted.text,
      ...(extracted.turnStart === undefined ? {} : { turnStart: extracted.turnStart }),
    })
  }
  messages.sort((left, right) => left.seq - right.seq)
  return messages
}
