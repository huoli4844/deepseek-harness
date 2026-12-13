/** 对话同步投影：只提取人工输入与已完成轮次的最终可见回复，不依赖网络或界面。 */
import type { SessionWireEvent } from '@deepseek-ai/dsh-api-session-controller/types'
import type { ConversationEntry } from '../conversation-sync/model.ts'

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

function visibleText(message: unknown): string {
  const content = record(message)?.content
  if (!Array.isArray(content)) return ''
  return content.flatMap((block) => {
    const value = record(block)
    return value?.type === 'text' && typeof value.text === 'string' ? [value.text] : []
  }).join('\n').trim()
}

/** 人工输入到达时立即保存；助手仅在轮次结束后保存最终文本。 */
export function shouldSyncConversationEvent(event: SessionWireEvent): boolean {
  return event.type === 'turn/end'
    || (event.type === 'user/message' && record(record(event.data)?.source)?.kind === 'user')
}

/** 按轮次结算回复；跳过模型推理、工具调用、注入上下文和未完成的流。 */
export function conversationEntries(events: readonly SessionWireEvent[]): readonly ConversationEntry[] {
  const entries: ConversationEntry[] = []
  const replies = new Map<number, { text: string; time: number }>()
  for (const event of [...events].sort((a, b) => a.seq - b.seq)) {
    const data = record(event.data)
    if (event.type === 'user/message' && record(data?.source)?.kind === 'user') {
      const text = visibleText(data)
      if (text) entries.push({ role: 'user', text, time: new Date(event.time).toISOString() })
    }
    if (event.type === 'assistant/message') {
      const text = visibleText(data?.message)
      if (typeof data?.turn === 'number') {
        if (text && data.interrupted !== true) replies.set(data.turn, { text, time: event.time })
        else replies.delete(data.turn)
      }
    }
    if (event.type === 'turn/end' && typeof data?.turn === 'number') {
      const reply = replies.get(data.turn)
      if (reply && record(data.reason)?.kind === 'completed') {
        entries.push({ role: 'assistant', text: reply.text, time: new Date(reply.time).toISOString() })
      }
      replies.delete(data.turn)
    }
  }
  return entries
}
