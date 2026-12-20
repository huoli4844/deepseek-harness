// @vitest-environment jsdom
/** 开场卡片与显隐验证；使用测试快照，不请求后台或模型。 */
import { Context } from '@deepseek-ai/cordis'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { LocaleScope, useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { afterEach, expect, it, vi } from 'vitest'
import { Suggestions } from '../src/client/Suggestions.tsx'
import { en, zh } from '../src/client/locales.ts'
import { readSuggestions } from '../src/client/source.ts'
import { showSuggestions } from '../src/client/viewmodel.ts'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  const localeContext = await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')
  return localeContext
})

const contexts: Context[] = []
afterEach(async () => {
  cleanup()
  await Promise.all(contexts.splice(0).map(ctx => ctx.fiber.dispose()))
})
function createLocale(active: 'zh' | 'en' = 'zh') {
  const ctx = new Context()
  contexts.push(ctx)
  const locale = new LocaleRuntime(ctx)
  locale.register('yuanshu.conversationHome', 'en', { ...en })
  locale.register('yuanshu.conversationHome', 'zh', { ...zh })
  if (locale.getSnapshot().active !== active) locale.setLocale(active)
  return locale
}
function LocalizedHome({ onSelect }: { readonly onSelect: (prompt: string) => void }) {
  const t = useLocaleText()
  return <Suggestions groups={readSuggestions(t)} onSelect={onSelect} />
}
const session = { blank: true, promptAttempted: false, running: false, removed: false, subagent: null }
const input = { draft: '', attachmentIds: [] }

it('三组内容均可见，点击只回传对应问题并说明当前非实时来源', () => {
  const locale = createLocale()
  const onSelect = vi.fn()
  const bound = locale.bind('yuanshu.conversationHome')
  const groups = readSuggestions((key, params) => bound(key as Parameters<typeof bound>[0], params))
  render(<LocaleScope locale={locale} namespace="yuanshu.conversationHome">
    <LocalizedHome onSelect={onSelect} /></LocaleScope>)
  for (const group of groups) {
    if (group.title) expect(screen.getByRole('heading', { name: group.title })).toBeDefined()
    for (const item of group.items) {
      fireEvent.click(screen.getByText(group.id === 'team' ? item.label : item.prompt))
      expect(onSelect).toHaveBeenLastCalledWith(item.prompt)
    }
  }
  expect(onSelect).toHaveBeenCalledTimes(11)
  act(() => { locale.setLocale('en') })
  expect(screen.getByRole('heading', { name: 'Frequently asked by others' })).toBeDefined()
  expect(screen.getByRole('region', { name: 'New conversation suggestions' })).toBeDefined()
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
