/** 验证新回合、历史事件与不可朗读内容的分界，不使用真实会话。 */
import { expect, it } from 'vitest'
import { createMessage, createUserMessage } from '@deepseek-ai/dsh-llm/src/message.ts'
import type { SessionEventLikeEntry } from '@deepseek-ai/dsh-api-session-controller/client'
import { SessionSeq } from '@deepseek-ai/dsh-session/types'
import { answerAfter, voiceInstructionRule, voicePrompt } from '../src/client/session.ts'
import { UserTextDocument } from '../../../client/ui-conversation/src/client/conversation/user-text-document.ts'

it('聊天只展示语音原话，普通消息保持原样，模型提示不限制篇幅', () => {
  const question = '请详细介绍今天的待办'
  const prompt = voicePrompt(question)
  expect(prompt).not.toMatch(/八十字|一到三句/u)
  const document = new UserTextDocument()
  const display = (text: string) => document.evaluate({ text, facts: {} }, [voiceInstructionRule])
    .map(node => node.id === 'text' ? node.data.display ?? node.data.text : '').join('')
  expect(display(prompt)).toBe(question)
  expect(display(prompt + '是指什么')).toBe(prompt + '是指什么')
})

it('语音提问保留原话并仅约束当轮回答', () => {
  expect(voicePrompt('今天有什么待办')).toMatch(/^今天有什么待办\s+（仅本轮语音回答：先说结论/u)
})

function events(reason: 'completed' | 'aborted' = 'completed'): SessionEventLikeEntry[] {
  const entries: SessionEventLikeEntry[] = [
    { type: 'event', event: { seq: SessionSeq(0), time: 0, type: 'turn/start', data: { turn: 2 } } },
    { type: 'event', event: { seq: SessionSeq(1), time: 1, type: 'user/message', surfaceOp: 'append',
      data: createUserMessage({ content: [{ type: 'text', text: '进度' }], source: { kind: 'user' } }) } },
    { type: 'event', event: { seq: SessionSeq(2), time: 2, type: 'assistant/message', surfaceOp: 'append',
      data: { turn: 2, step: 1, stream: [], message: createMessage({ role: 'assistant',
        content: [{ type: 'text', text: '查询中' }], source: { kind: 'model', provider: 'fake', model: 'fake' } }) } } },
    { type: 'event', event: { seq: SessionSeq(3), time: 3, type: 'assistant/message', surfaceOp: 'append',
      data: { turn: 2, step: 1, stream: [], message: createMessage({ role: 'assistant', content: [
        { type: 'reasoning', text: '内部推理' }, { type: 'text', text: '完成' },
      ], source: { kind: 'model', provider: 'fake', model: 'fake' } }) } } },
    { type: 'event', event: { seq: SessionSeq(4), time: 4, type: 'turn/end', data: { turn: 2, reason: reason === 'completed'
      ? { kind: 'completed' } : { kind: 'aborted', reason: { kind: 'legacy' } } } } },
  ]
  return entries
}

it('只读本轮最后一条可见回复，跳过历史、其他提问及未完成轮次', () => {
  const input = events()
  expect(answerAfter(input, -1, '进度')).toBe('完成')
  expect(answerAfter(input, 4, '进度')).toBeUndefined()
  expect(answerAfter(input, -1, '其它问题')).toBeUndefined()
  expect(answerAfter(input.slice(0, -1), -1, '进度')).toBeUndefined()
  expect(answerAfter(events('aborted'), -1, '进度')).toBe('')
})
