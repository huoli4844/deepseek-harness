// @vitest-environment jsdom
/** 数字人形象设置分区冒烟测试：内置四款可选、选择写入本地并广播、自定义导入入口存在。 */
import { describe, expect, it, vi } from 'vitest'
import { act, render, screen, fireEvent } from '@testing-library/react'
import { AvatarSettingsSection } from '../src/client/AvatarSettingsSection.tsx'
import { createWakePhraseStore } from '../../yuanshu-platform-core/src/client/app/wake-phrase.ts'
import { createReminderChannel } from '../../yuanshu-platform-core/src/client/app/reminder-channel.ts'
import { AVATAR_SELECTION_KEY, AVATAR_SELECTION_EVENT, DEFAULT_AVATAR_SELECTION } from '../src/client/avatar-model.ts'
import { Avatar3dLocale, createTestLocale } from './locale.tsx'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  return await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')
})

describe('数字人形象设置分区', () => {
  it('主动提醒默认收起，播报标题需另行选择，可设置跨日静默', () => {
    const channel = createReminderChannel()
    channel.preferences.set({ enabled: false, added: true, soon: true, overdue: true,
      speak: false, details: false, quiet: false, from: '22:00', to: '08:00' })
    const { unmount } = render(<Avatar3dLocale><AvatarSettingsSection reminders={channel} /></Avatar3dLocale>)
    expect(screen.queryByLabelText('语音播报数量')).toBeNull()
    fireEvent.click(screen.getByLabelText('主动提醒待办'))
    expect(screen.queryByLabelText('同时读出首条待办标题')).toBeNull()
    fireEvent.click(screen.getByLabelText('语音播报数量'))
    expect(channel.preferences.getSnapshot()?.details).toBe(false)
    fireEvent.click(screen.getByLabelText('免打扰（北京时间）'))
    fireEvent.change(screen.getByLabelText('从'), { target: { value: '21:00' } })
    expect(channel.preferences.getSnapshot()?.from).toBe('21:00')
    unmount()
  })
  it('校验短句、保存到本机并可恢复默认口令', () => {
    const store = createWakePhraseStore()
    const { unmount } = render(<Avatar3dLocale><AvatarSettingsSection wakePhrase={store} /></Avatar3dLocale>)
    const input = screen.getByRole('textbox', { name: '语音唤醒词' }) as HTMLInputElement
    expect(input.value).toBe('你好，元枢')
    for (const value of ['', '？', '啊', '一二三四五六七八九十百', '关闭，唤醒', '结束对话']) {
      fireEvent.change(input, { target: { value } })
      fireEvent.click(screen.getByRole('button', { name: '保存' }))
      expect(input.getAttribute('aria-invalid')).toBe('true')
      expect(store.getSnapshot()).toBe(store.defaultPhrase)
    }
    fireEvent.change(input, { target: { value: '小星，小星' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(createWakePhraseStore().getSnapshot()).toBe('小星小星')
    fireEvent.click(screen.getByRole('button', { name: '恢复默认' }))
    expect(input.value).toBe(store.defaultPhrase)
    unmount()
  })
  it('展示四款内置形象与自定义卡片，默认选中内置默认项', () => {
    const { unmount } = render(<Avatar3dLocale><AvatarSettingsSection /></Avatar3dLocale>)
    for (const label of ['职业女士', '卡通男士', '写实男士', '通勤女士', '自定义']) {
      expect(screen.getByText(label), label).toBeTruthy()
    }
    expect(screen.getByRole('button', { name: /职业女士/ }).getAttribute('aria-pressed')).toBe('true')
    unmount()
  })
  it('点击内置形象即写入本地存储并广播换装事件', () => {
    const { unmount } = render(<Avatar3dLocale><AvatarSettingsSection /></Avatar3dLocale>)
    let notified = 0
    const onSelection = () => { notified += 1 }
    window.addEventListener(AVATAR_SELECTION_EVENT, onSelection)
    fireEvent.click(screen.getByRole('button', { name: /卡通男士/ }))
    expect(window.localStorage.getItem(AVATAR_SELECTION_KEY)).toBe('male-cartoon')
    expect(screen.getByRole('button', { name: /卡通男士/ }).getAttribute('aria-pressed')).toBe('true')
    expect(notified).toBe(1)
    window.removeEventListener(AVATAR_SELECTION_EVENT, onSelection)
    unmount()
  })
  it('自定义导入入口存在；本机无存储数据时自定义卡片不可用', async () => {
    window.localStorage.removeItem(AVATAR_SELECTION_KEY)
    window.localStorage.setItem(AVATAR_SELECTION_KEY, DEFAULT_AVATAR_SELECTION)
    const { unmount } = render(<Avatar3dLocale><AvatarSettingsSection /></Avatar3dLocale>)
    // jsdom 无 IndexedDB，自定义预览异步收敛为不可用状态。
    expect(await screen.findByText('导入自定义形象')).toBeTruthy()
    expect(screen.getByRole('button', { name: /自定义/ }).hasAttribute('disabled')).toBe(true)
    unmount()
  })
  it('切换语言后形象与唤醒设置立即显示英文', () => {
    const store = createWakePhraseStore()
    const channel = createReminderChannel()
    const locale = createTestLocale()
    const { unmount } = render(<Avatar3dLocale locale={locale}>
      <AvatarSettingsSection wakePhrase={store} reminders={channel} />
    </Avatar3dLocale>)
    expect(screen.getByRole('heading', { name: '数字人形象' })).toBeTruthy()
    act(() => { locale.setActive('en') })
    expect(screen.getByRole('heading', { name: 'Digital human avatar' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Professional woman/ })).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Voice wake phrase' })).toBeTruthy()
    unmount()
  })
})
