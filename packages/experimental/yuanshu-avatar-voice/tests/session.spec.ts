/** 验证新回合、历史事件与不可朗读内容的分界，不使用真实会话。 */
import { expect, it } from 'vitest'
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

function events(reason = 'completed') {
  return [
    { type: 'turn/start', data: { turn: 2 } },
    { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '进度' }] } },
    { type: 'assistant/message', data: { turn: 2, message: { content: [{ type: 'text', text: '查询中' }] } } },
    { type: 'assistant/message', data: { turn: 2, message: { content: [
      { type: 'reasoning', text: '内部推理' }, { type: 'text', text: '完成' },
    ] } } },
    { type: 'turn/end', data: { turn: 2, reason: { kind: reason } } },
  ].map((event, seq) => ({ type: 'event', event: { ...event, seq } }))
}

it('只读本轮最后一条可见回复，跳过历史、其他提问及未完成轮次', () => {
  const input = events()
  expect(answerAfter(input, -1, '进度')).toBe('完成')
  expect(answerAfter(input, 4, '进度')).toBeUndefined()
  expect(answerAfter(input, -1, '其它问题')).toBeUndefined()
  expect(answerAfter(input.slice(0, -1), -1, '进度')).toBeUndefined()
  expect(answerAfter(events('aborted'), -1, '进度')).toBe('')
})
