// @vitest-environment jsdom
/** 形象浮层渲染冒烟测试：jsdom 无 WebGL，断言内置形象直出与隐藏交互不崩溃。 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { useSyncExternalStore } from 'react'
import { AvatarOverlay } from '../src/client/VrmAvatar.tsx'
import { AvatarHost, AvatarSettingsHost } from '../src/client/AvatarHost.tsx'
import { createAvatarEnabledStore } from '../../yuanshu-platform-core/src/client/app/avatar-enabled.ts'
import { createAssistantService } from '../../yuanshu-platform-core/src/client/app/assistant-service.ts'
import { Avatar3dLocale, createTestLocale } from './locale.tsx'

// 平台核完整 bundle 依赖宿主运行时，冒烟测试只关注浮层自身渲染逻辑。
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  const localeContext = await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')
  return {
    ...localeContext,
    currentWindowMode: () => 'workbench',
    movePetWindow: () => Promise.reject(new Error('桌面桥不可用')),
    switchWindowMode: () => Promise.resolve(),
    fetchTodos: () => Promise.resolve([]),
    petReminder: () => undefined,
    openTodoCount: () => 0,
  }
})

describe('数字人形象浮层渲染冒烟', () => {
  it('设置默认关闭浮层，取消勾选后停止语音', () => {
    const unused = async (): Promise<never> => { throw new Error('不应创建会话') }
    const assistant = createAssistantService({ identityGuard: () => () => true,
      openSession: unused, openExisting: unused, createSession: unused })
    const stop = vi.fn()
    assistant.voice.set({ getSnapshot: () => '', subscribe: () => () => {}, toggle: vi.fn(), stop })
    localStorage.removeItem('yuanshu-avatar-enabled:local')
    const enabled = createAvatarEnabledStore()
    const useEnabled = <T,>(select: (value: boolean) => T) => select(useSyncExternalStore(enabled.subscribe, enabled.getSnapshot))
    const view = render(<Avatar3dLocale><><AvatarHost assistant={assistant} useEnabled={useEnabled} />
      <AvatarSettingsHost assistant={assistant} useEnabled={useEnabled} setEnabled={enabled.set} /></></Avatar3dLocale>)
    const checkbox = screen.getByRole('checkbox', { name: '启用数字人' })
    expect(screen.queryByRole('region', { name: '数字人形象' })).toBeNull()
    expect(stop).not.toHaveBeenCalled()
    fireEvent.click(checkbox)
    expect(screen.getByRole('img', { name: '数字人形象' })).toBeTruthy()
    fireEvent.click(checkbox)
    expect(screen.queryByRole('img', { name: '数字人形象' })).toBeNull()
    expect(stop).toHaveBeenCalled()
    view.unmount()
  })
  it('待办由当前租户直接导航，形象不再读取清单', () => {
    const unused = async (): Promise<never> => { throw new Error('不应创建会话') }
    const assistant = createAssistantService({ identityGuard: () => () => true,
      openSession: unused, openExisting: unused, createSession: unused })
    const open = vi.fn(), read = vi.fn(unused)
    assistant.reminders.source.set({ open, read })
    const view = render(<Avatar3dLocale><AvatarOverlay assistant={assistant} /></Avatar3dLocale>)
    fireEvent.click(screen.getByText('待办'))
    expect(open).toHaveBeenCalledOnce()
    expect(read).not.toHaveBeenCalled()
    view.unmount()
  })
  it('唤醒开关显示麦克风状态，单独切换不触发手动语音', async () => {
    const unused = async (): Promise<never> => { throw new Error('待机不应创建会话') }
    const assistant = createAssistantService({ identityGuard: () => () => true,
      openSession: unused, openExisting: unused, createSession: unused })
    let enabled = false
    const listeners = new Set<() => void>()
    const toggle = vi.fn()
    const resumeWake = vi.fn()
    assistant.voice.set({ toggle, resumeWake, stop: vi.fn(), wakeEnabled: () => enabled,
      toggleWake: () => { enabled = !enabled; for (const notify of listeners) notify() },
      subscribe: (notify) => { listeners.add(notify); return () => listeners.delete(notify) },
      getSnapshot: () => enabled ? '待唤醒 · 说“你好，元枢”' : '' })
    const { unmount } = render(<Avatar3dLocale><AvatarOverlay assistant={assistant} /></Avatar3dLocale>)
    await screen.findByAltText('数字人形象')
    expect(resumeWake).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: '语音唤醒', pressed: false }))
    expect(screen.getByRole('status').textContent).toContain('你好，元枢')
    fireEvent.click(screen.getByRole('button', { name: '关闭唤醒', pressed: true }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(toggle).not.toHaveBeenCalled()
    unmount()
  })
  it('字幕默认关闭，可在形象上直接切换，不触发对话', async () => {
    const unused = async (): Promise<never> => { throw new Error('不应直接创建会话') }
    const assistant = createAssistantService({ identityGuard: () => () => true,
      openSession: unused, openExisting: unused, createSession: unused })
    const toggle = vi.fn()
    assistant.voice.set({ toggle, stop: vi.fn(), subscribe: () => () => {}, getSnapshot: () => '正在回答', caption: () => '下午三点开会。' })
    const { unmount } = render(<Avatar3dLocale><AvatarOverlay assistant={assistant} /></Avatar3dLocale>)
    await screen.findByAltText('数字人形象')
    const button = screen.getByRole('button', { name: '字幕' })
    expect(screen.queryByText('下午三点开会。')).toBeNull()
    fireEvent.click(button)
    expect(screen.getByRole('status').textContent).toBe('下午三点开会。')
    fireEvent.click(button)
    expect(screen.getByRole('status').textContent).toBe('正在回答')
    expect(toggle).not.toHaveBeenCalled()
    unmount()
  })
  it('单击启动语音、拖动不触发问答，仅文字入口打开浮窗', async () => {
    const unused = async (): Promise<never> => { throw new Error('不应直接创建会话') }
    const assistant = createAssistantService({ identityGuard: () => () => true,
      openSession: unused, openExisting: unused, createSession: unused })
    const toggle = vi.fn(), stop = vi.fn()
    assistant.voice.set({ toggle, stop, subscribe: () => () => {}, getSnapshot: () => '聆听中' })
    const { unmount } = render(<Avatar3dLocale><AvatarOverlay assistant={assistant} /></Avatar3dLocale>)
    await screen.findByAltText('数字人形象')
    const avatar = screen.getByRole('region', { name: '数字人形象' })
    avatar.setPointerCapture = vi.fn()
    fireEvent.pointerDown(avatar, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerUp(avatar)
    expect(toggle).toHaveBeenCalledOnce()
    expect(screen.getByRole('status').textContent).toBe('聆听中')
    fireEvent.pointerDown(avatar, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(avatar, { clientX: 80, clientY: 40 })
    fireEvent.pointerUp(avatar)
    expect(toggle).toHaveBeenCalledOnce()
    expect(assistant.getSnapshot()).toBeUndefined()
    fireEvent(window, new Event('yuanshu-avatar-voice-toggle'))
    expect(toggle).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByText('文字问答'))
    expect(stop).toHaveBeenCalled()
    expect(assistant.getSnapshot()).toBeDefined()
    unmount()
  })
  it('默认渲染内置形象立绘，悬浮操作含待办/对话/数字人小窗，无导入入口', async () => {
    const { unmount } = render(<Avatar3dLocale><AvatarOverlay /></Avatar3dLocale>)
    // 内置形象选择走打包资源 URL，立绘加载即收敛为就绪状态。
    expect(await screen.findByAltText('数字人形象')).toBeTruthy()
    expect(screen.queryByText('导入形象')).toBeNull()
    expect(screen.queryByText('示例模型')).toBeNull()
    expect(screen.getByText('待办')).toBeTruthy()
    expect(screen.getByText('语音')).toBeTruthy()
    expect(screen.getByText('文字问答')).toBeTruthy()
    expect(screen.getByText('数字人小窗')).toBeTruthy()
    expect(screen.getByText('隐藏')).toBeTruthy()
    unmount()
  })
  it('点击隐藏后浮层卸载，页面无残留', async () => {
    const { unmount } = render(<Avatar3dLocale><AvatarOverlay /></Avatar3dLocale>)
    await screen.findByAltText('数字人形象')
    fireEvent.click(screen.getByText('隐藏'))
    expect(screen.queryByAltText('数字人形象')).toBeNull()
    expect(document.querySelector('section[aria-label="数字人形象"]')).toBeNull()
    unmount()
  })
  it('英文语言下浮层操作与形象描述显示英文', async () => {
    const locale = createTestLocale('en')
    const { unmount } = render(<Avatar3dLocale locale={locale}><AvatarOverlay /></Avatar3dLocale>)
    expect(await screen.findByAltText('Digital human avatar')).toBeTruthy()
    expect(screen.getByText('Todos')).toBeTruthy()
    expect(screen.getByText('Voice')).toBeTruthy()
    expect(screen.getByText('Hide')).toBeTruthy()
    unmount()
  })
})
