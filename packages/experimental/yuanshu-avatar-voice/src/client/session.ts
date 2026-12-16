/** 订阅语音回合，只向播放器交付可见文本，不读取推理或工具参数。 */
import type { SessionReference, SessionEventLikeEntry } from '@deepseek-ai/dsh-api-session-controller/client'
import type { UserTextRule } from '@deepseek-ai/dsh-client-ui-conversation/client'

const instruction = '\n\n（仅本轮语音回答：先说结论，用自然口语讲清重点，突出关键数字、风险或下一步。保留必要确认，不复述问题。根据问题复杂度和用户要求展开。）'
const previous = '\n\n（仅本轮语音回答：先说结论，默认一到三句、八十字以内，只说关键数字、风险或下一步。保留必要确认，不复述问题。明确要求详细说明时可展开。）'

/** 仅在聊天显示时隐藏完整的语音后缀，保留原文供模型和回合匹配使用。 */
export const voiceInstructionRule: UserTextRule<'yuanshu.voice-instruction'> = {
  id: 'yuanshu.voice-instruction', order: 900,
  match(text, from) {
    const suffix = [instruction, previous].find(value => text.endsWith(value))
    if (!suffix) return undefined
    const start = text.length - suffix.length
    if (start <= 0 || start < from) return undefined
    return { id: 'text', start, end: text.length, data: { text: suffix, display: '' } }
  },
}

/** 简短要求仅随本次语音提问发送，允许员工主动要求展开。 */
export function voicePrompt(text: string): string {
  return text.trim() + instruction
}

/** 匹配本次输入，实时快照被正式消息替换时保留相同的文本前缀。 */
export function answerAfter(entries: readonly SessionEventLikeEntry[], after: number, text: string,
  preview?: (partial: string) => void): string | undefined {
  let turn: number | undefined
  let matched = false
  let answer = ''
  let attempt = ''
  let partial = ''
  for (const entry of entries) {
    if (entry.event.seq <= after) continue
    if (entry.type === 'transient') {
      const { turn: owner, chunk, attemptId } = entry.event.data
      if (!matched || turn !== owner) continue
      if (attempt !== attemptId) { attempt = attemptId; partial = '' }
      if (chunk.type === 'text-delta') partial += chunk.text
      if (chunk.type === 'tool-call-delta') partial = ''
      continue
    }
    const event = entry.event
    if (event.type === 'turn/start') {
      turn = event.data.turn
      matched = false
      answer = ''
      partial = ''
    }
    if (turn === undefined) continue
    if (event.type === 'user/message' && event.data.source.kind === 'user') {
      matched = event.data.content.flatMap(block => block.type === 'text' ? [block.text] : []).join('').trim() === text
    }
    if (!matched) continue
    if (event.type === 'assistant/message' && event.data.turn === turn) {
      partial = ''
      answer = event.data.interrupted ? '' : event.data.message.content.flatMap(block => block.type === 'text' ? [block.text] : []).join(' ').trim()
    }
    if (event.type === 'turn/end' && event.data.turn === turn) return event.data.reason.kind === 'completed' ? answer : ''
  }
  if (matched && partial) preview?.(partial)
  return undefined
}

/** 在提交前订阅，快速回复与异步回执可以任意先后到达。 */
export async function ask(reference: SessionReference, text: string, signal: AbortSignal,
  preview?: (partial: string) => void): Promise<string> {
  signal.throwIfAborted()
  const { session, eventSource } = reference.binding
  if (session.getSnapshot().running) throw new Error('会话忙碌')
  const entries = eventSource.getSnapshot().entries
  const after = entries.findLast(entry => entry.type === 'event')?.event.seq ?? -1
  const reply = Promise.withResolvers<string>()
  const prompt = voicePrompt(text)
  const unsubscribe = eventSource.subscribe(() => {
    const answer = answerAfter(eventSource.getSnapshot().entries, after, prompt, preview)
    if (answer !== undefined) reply.resolve(answer)
  })
  const cancel = () => { unsubscribe(); reply.resolve('') }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const result = await session.prompt([{ type: 'text', text: prompt }], 'queue', signal)
    if (!result.ok) throw new Error('语音消息未提交')
    return await reply.promise
  } finally {
    signal.removeEventListener('abort', cancel)
    unsubscribe()
  }
}
