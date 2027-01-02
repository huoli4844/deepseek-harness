// @vitest-environment jsdom
/** 形象浮层渲染冒烟测试：jsdom 无 WebGL，断言内置形象直出与隐藏交互不崩溃。 */
import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { useSyncExternalStore } from 'react'
import { AvatarOverlay } from '../src/client/VrmAvatar.tsx'
import { AvatarHost, AvatarSettingsHost } from '../src/client/AvatarHost.tsx'
import { createAvatarEnabledStore } from '../../yuanshu-platform-core/src/client/app/avatar-enabled.ts'
import { createAssistantService } from '../../yuanshu-platform-core/src/client/app/assistant-service.ts'
import type { GlobalStandardProps } from '@deepseek-ai/dsh-client-ui-slots/client'

const unusedStandardHook = (): never => { throw new Error('浮层测试不应读取标准插槽数据') }
const standardProps: GlobalStandardProps = {
  useDocumentPortal: unusedStandardHook,
  useDocumentViewport: unusedStandardHook,
  usePanelInfo: unusedStandardHook,
  useRemoteAccess: unusedStandardHook,
  useSessions: unusedStandardHook,
  useSessionRetainInfo: unusedStandardHook,
  useSessionAccess: unusedStandardHook,
  useMediaQuery: unusedStandardHook,
  useMobile: unusedStandardHook,
  useSessionStatus: unusedStandardHook,
  useWorkspaces: unusedStandardHook,
  useWorkspaceAccess: unusedStandardHook,
  useTheme: unusedStandardHook,
  useContextMenu: unusedStandardHook,
  useResource: unusedStandardHook,
}

// 平台核完整 bundle 依赖宿主运行时，冒烟测试只关注浮层自身渲染逻辑。
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  currentWindowMode: () => 'workbench',
  movePetWindow: () => Promise.reject(new Error('桌面桥不可用')),
  switchWindowMode: () => Promise.resolve(),
  fetchTodos: () => Promise.resolve([]),
  petReminder: () => undefined,
  openTodoCount: () => 0,
}))

describe('数字人形象浮层渲染冒烟', () => {
  it('数字人固定关闭，设置页无法开启且历史启用状态不生效', () => {
    const unused = async (): Promise<never> => { throw new Error('不应创建会话') }
    const assistant = createAssistantService({ identityGuard: () => () => true,
      openSession: unused, openExisting: unused, createSession: unused })
    const stop = vi.fn()
    assistant.voice.set({ getSnapshot: () => '', subscribe: () => () => {}, toggle: vi.fn(), stop })
    localStorage.setItem('yuanshu-avatar-enabled:local', 'true')
    const enabled = createAvatarEnabledStore()
    expect(enabled.getSnapshot()).toBe(false)
    enabled.set(true)
    expect(enabled.getSnapshot()).toBe(false)
    const useEnabled = <T,>(select: (value: boolean) => T) => select(useSyncExternalStore(enabled.subscribe, enabled.getSnapshot))
    const view = render(<><AvatarHost assistant={assistant} useEnabled={useEnabled} />
      <AvatarSettingsHost assistant={assistant} useEnabled={useEnabled} setEnabled={enabled.set} /></>)
    const checkbox = screen.getByRole('checkbox', { name: '启用数字人' }) as HTMLInputElement
    expect(checkbox.disabled).toBe(true)
    expect(checkbox.checked).toBe(false)
    expect(screen.getByText('当前版本已停用数字人，无法开启。')).toBeTruthy()
    expect(screen.queryByRole('region', { name: '数字人形象' })).toBeNull()
    expect(stop).not.toHaveBeenCalled()
    fireEvent.click(checkbox)
    expect(screen.queryByRole('img', { name: '数字人形象' })).toBeNull()
    expect(stop).not.toHaveBeenCalled()
    view.unmount()
    localStorage.removeItem('yuanshu-avatar-enabled:local')
  })
  it('待办由当前租户直接导航，形象不再读取清单', () => {
    const unused = async (): Promise<never> => { throw new Error('不应创建会话') }
    const assistant = createAssistantService({ identityGuard: () => () => true,
      openSession: unused, openExisting: unused, createSession: unused })
    const open = vi.fn(), read = vi.fn(unused)
    assistant.reminders.source.set({ open, read })
    const view = render(<AvatarOverlay {...standardProps} assistant={assistant} />)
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
    const { unmount } = render(<AvatarOverlay {...standardProps} assistant={assistant} />)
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
    const { unmount } = render(<AvatarOverlay {...standardProps} assistant={assistant} />)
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
    const { unmount } = render(<AvatarOverlay {...standardProps} assistant={assistant} />)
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
    const { unmount } = render(<AvatarOverlay />)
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
    const { unmount } = render(<AvatarOverlay />)
    await screen.findByAltText('数字人形象')
    fireEvent.click(screen.getByText('隐藏'))
    expect(screen.queryByAltText('数字人形象')).toBeNull()
    expect(document.querySelector('section[aria-label="数字人形象"]')).toBeNull()
    unmount()
  })
})
