// @vitest-environment jsdom
/** 开场卡片与显隐验证；使用测试快照，不请求后台或模型。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Suggestions } from '../src/client/Suggestions.tsx'
import { readSuggestions } from '../src/client/source.ts'
import { showSuggestions } from '../src/client/viewmodel.ts'

afterEach(cleanup)
const session = { blank: true, promptAttempted: false, running: false, removed: false, subagent: null }
const input = { draft: '', attachmentIds: [] }

it('三组内容均可见，点击只回传对应问题并说明当前非实时来源', () => {
  const onSelect = vi.fn()
  const groups = readSuggestions()
  render(<Suggestions groups={groups} onSelect={onSelect} />)
  for (const group of groups) {
    expect(screen.getByRole('heading', { name: group.title })).toBeDefined()
    expect(screen.getByText(group.note)).toBeDefined()
    for (const item of group.items) {
      fireEvent.click(screen.getByText(group.id === 'team' ? item.label : item.prompt))
      expect(onSelect).toHaveBeenLastCalledWith(item.prompt)
    }
  }
  expect(onSelect).toHaveBeenCalledTimes(11)
})

it('只对空白未编辑会话显示，不干扰已发送、运行中、子会话或带草稿附件的对话', () => {
  // 显隐规则仅消费这些字段，完整宿主快照由真实会话插槽提供。
  const visible = (s: Parameters<typeof showSuggestions>[0]['session'] = session,
    i: Parameters<typeof showSuggestions>[0]['input'] = input) => showSuggestions({ session: s, input: i })
  expect(visible()).toBe(true)
  expect(visible({ ...session, blank: false })).toBe(false)
  expect(visible({ ...session, promptAttempted: true })).toBe(false)
  expect(visible({ ...session, running: true })).toBe(false)
  expect(visible({ ...session, removed: true })).toBe(false)
  expect(visible({ ...session, subagent: {} })).toBe(false)
  expect(visible(session, { ...input, draft: '保留我的问题' })).toBe(false)
  expect(visible(session, { ...input, attachmentIds: ['attachment'] })).toBe(false)
})
