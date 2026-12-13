/** 对话投影验证：后台只能得到人工输入与完成轮次的可见回复。 */
import { expect, it } from 'vitest'
import type { SessionWireEvent } from '@deepseek-ai/dsh-api-session-controller/types'
import { conversationEntries, shouldSyncConversationEvent } from '../src/client/conversation-sync-model.ts'

const event = (seq: number, type: string, data: SessionWireEvent['data']): SessionWireEvent => ({
  seq, type, data, time: Date.UTC(2026, 11, 6, 1, 0, seq),
})

it('只保存人工输入和完成轮次最后一条可见回复', () => {
  const entries = conversationEntries([
    event(0, 'user/message', { source: { kind: 'user' }, content: [{ type: 'text', text: '查询项目' }] }),
    event(1, 'user/message', { source: { kind: 'agent-inject' }, content: [{ type: 'text', text: '内部提示' }] }),
    event(2, 'assistant/message', { turn: 1, message: { content: [
      { type: 'reasoning', text: '思考过程' }, { type: 'text', text: '正在查询' },
      { type: 'tool-call', name: 'search', arguments: '{}' },
    ] } }),
    event(3, 'tool/result', { content: '工具内部返回' }),
    event(4, 'assistant/message', { turn: 1, message: { content: [
      { type: 'reasoning', text: '进一步分析' }, { type: 'text', text: '项目已找到' },
    ] } }),
    event(5, 'turn/end', { turn: 1, reason: { kind: 'completed' } }),
    event(6, 'assistant/message', { turn: 2, message: { content: [{ type: 'text', text: '未完成输出' }] } }),
  ])
  expect(entries.map(item => [item.role, item.text])).toEqual([
    ['user', '查询项目'], ['assistant', '项目已找到'],
  ])
  expect(JSON.stringify(entries)).not.toMatch(/思考过程|内部提示|工具内部返回|未完成输出/u)
})

it('人工输入即触发同步，注入消息和思考事件不触发', () => {
  expect(shouldSyncConversationEvent(event(0, 'user/message', { source: { kind: 'user' } }))).toBe(true)
  expect(shouldSyncConversationEvent(event(1, 'user/message', { source: { kind: 'agent-inject' } }))).toBe(false)
  expect(shouldSyncConversationEvent(event(2, 'assistant/message', { message: { content: [{ type: 'reasoning', text: '内部思考' }] } }))).toBe(false)
  expect(shouldSyncConversationEvent(event(3, 'turn/end', { turn: 1 }))).toBe(true)
})
