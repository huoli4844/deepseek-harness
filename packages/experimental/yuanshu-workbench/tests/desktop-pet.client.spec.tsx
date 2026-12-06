// @vitest-environment jsdom
/** 工作台与独立窗口桌宠共用悬停操作，保留拖动能力。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DesktopPet } from '../src/client/app/DesktopPet.tsx'
import { DesktopPetSettings } from '../src/client/app/DesktopPetSettings.tsx'
import { WindowModeSettings } from '../src/client/app/WindowModeSettings.tsx'
import { DesktopPetWindow } from '../src/client/app/DesktopPetWindow.tsx'
import { readDesktopPetPreferences } from '../src/client/app/desktop-pet.ts'
import { openTodoCount, petReminder } from '../src/client/app/desktop-pet-reminders.ts'
import { clearPetTasks, consumePetTasks, queuePetTasks } from '../src/client/app/pet-navigation.ts'
import { petWorkspace, rememberPetWorkspace } from '../src/client/app/pet-workspace.ts'
import { expandPetWindow } from '../src/client/app/desktop-window-mode.ts'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { WorkspaceId, WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { TodoItem } from '../src/client/modules/todos/todos-model.ts'

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  })
})
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); vi.unstubAllGlobals() })

it('工作台桌宠悬停时可选择动作，点击形象不再触发切换', () => {
  const mode = vi.fn()
  const tasks = vi.fn()
  const voice = vi.fn()
  const value = readDesktopPetPreferences()
  const props = { onMode: mode, onTasks: tasks, onVoice: voice }
  const view = render(<DesktopPet preferences={value} {...props} />)
  expect(screen.queryByRole('group', { name: '桌宠快捷操作' })).toBeNull()
  view.rerender(<DesktopPet preferences={{ ...value, enabled: true }} openCount={2} {...props} />)
  expect(screen.queryByText('和我聊聊')).toBeNull()
  fireEvent.mouseEnter(screen.getByRole('img', { name: '桌面宠物' }))
  fireEvent.click(screen.getByRole('img', { name: '桌面宠物' }))
  expect(mode).not.toHaveBeenCalled()
  expect(voice).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '未完成待办 2，打开我的任务' }))
  fireEvent.click(screen.getByRole('button', { name: '语音对话' }))
  expect(screen.getByRole('group', { name: '窗口模式' })).toBeTruthy()
  expect(screen.getByRole('group', { name: '语音操作' })).toBeTruthy()
  expect(tasks).toHaveBeenCalledOnce()
  expect(voice).toHaveBeenCalledWith('dialogue')
})

it('设置选择形象及位置，并拒绝无效本地配置', () => {
  localStorage.setItem('yuanshu-workbench-desktop-pet', JSON.stringify({ enabled: true,
    character: 'unknown', position: 'top' }))
  expect(readDesktopPetPreferences()).toEqual({ enabled: true, character: 'cat', position: 'right' })
  const change = vi.fn()
  render(<DesktopPetSettings value={readDesktopPetPreferences()} onChange={change} />)
  fireEvent.click(screen.getByRole('button', { name: '小狐' }))
  expect(change).toHaveBeenCalledWith({ enabled: true, character: 'fox', position: 'right' })
  fireEvent.click(screen.getByRole('button', { name: '左下角' }))
  expect(change).toHaveBeenCalledWith({ enabled: true, character: 'cat', position: 'left' })
})

it('设置中的桌面模式选择经预加载桥切换', async () => {
  const set = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('dshDesktop', { windowMode: { set,
    shortcuts: vi.fn().mockResolvedValue({ platform: 'macos', bindings: {
      workbench: 'Command+Alt+1', chat: 'Command+Alt+2', pet: 'Command+Alt+3',
    }, unavailable: [] }),
    setShortcut: vi.fn(), resetShortcut: vi.fn(), recording: vi.fn().mockResolvedValue(undefined) } })
  render(<WindowModeSettings />)
  fireEvent.click(screen.getByRole('button', { name: '极简对话' }))
  await waitFor(() => { expect(set).toHaveBeenCalledWith('chat') })
  expect(localStorage.getItem('yuanshu-workbench-window-mode')).toBe('chat')
  expect(screen.queryByRole('group', { name: '点击宠物后的行为' })).toBeNull()
})

it('独立桌宠扇形工具栏提供模式、待办和语音动作', () => {
  const onVoice = vi.fn()
  const onMode = vi.fn()
  const onTasks = vi.fn()
  render(<DesktopPetWindow preferences={readDesktopPetPreferences()} appearanceClass="" openCount={3}
    onVoice={onVoice} onMode={onMode} onTasks={onTasks} />)
  expect(screen.queryByText('和我聊聊')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '语音对话' }))
  fireEvent.click(screen.getByRole('button', { name: '直接听写' }))
  fireEvent.click(screen.getByRole('button', { name: '切换极简模式' }))
  fireEvent.click(screen.getByRole('button', { name: '切换桌宠模式' }))
  fireEvent.click(screen.getByRole('button', { name: '退出桌宠' }))
  fireEvent.click(screen.getByRole('button', { name: '未完成待办 3，打开我的任务' }))
  expect(onVoice).toHaveBeenNthCalledWith(1, 'dialogue')
  expect(onVoice).toHaveBeenNthCalledWith(2, 'dictation')
  expect(screen.getByRole('group', { name: '窗口模式' })).toBeTruthy()
  expect(screen.getByRole('group', { name: '语音操作' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '切换极简模式' }).textContent).toBe('')
  for (const name of ['切换极简模式', '切换桌宠模式', '退出桌宠', '直接听写', '语音对话']) {
    expect(screen.getByRole('button', { name }).getAttribute('data-tooltip')).toBe(name)
  }
  expect(screen.getByRole('button', { name: '未完成待办 3，打开我的任务' })
    .getAttribute('data-tooltip')).toBe('打开我的任务')
  expect(onMode).toHaveBeenNthCalledWith(1, 'chat')
  expect(onMode).toHaveBeenNthCalledWith(2, 'pet')
  expect(onMode).toHaveBeenNthCalledWith(3, 'workbench')
  expect(onTasks).toHaveBeenCalledOnce()
})

it('独立桌宠形象接收指针并移动窗口，工具栏按钮不启动拖动', async () => {
  const movePet = vi.fn().mockResolvedValue('left')
  vi.stubGlobal('dshDesktop', { windowMode: { movePet } })
  const view = render(<DesktopPetWindow preferences={readDesktopPetPreferences()} appearanceClass=""
    onVoice={vi.fn()} onMode={vi.fn()} onTasks={vi.fn()} />)
  const portrait = screen.getByRole('img', { name: '桌面宠物' })
  fireEvent.pointerDown(portrait, { button: 0, pointerId: 1, screenX: 100, screenY: 200,
    clientX: 10, clientY: 10 })
  fireEvent.pointerMove(portrait, { pointerId: 1, screenX: 120, screenY: 215 })
  fireEvent.pointerUp(portrait, { pointerId: 1 })
  await waitFor(() => { expect(movePet).toHaveBeenCalledWith(110, 205) })
  await waitFor(() => { expect(document.getElementById('yuanshu-pet-portal')?.getAttribute('data-edge')).toBe('left') })
  fireEvent.pointerDown(screen.getByRole('button', { name: '语音对话' }),
    { button: 0, pointerId: 2, screenX: 200, screenY: 200 })
  expect(movePet).toHaveBeenCalledTimes(1)
  view.unmount()
})

it('桌宠语音面板可收起，窗口保持桌宠模式', async () => {
  const expandPet = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('dshDesktop', { windowMode: { current: 'pet', expandPet } })
  const close = vi.fn()
  render(<DesktopPetWindow preferences={readDesktopPetPreferences()} appearanceClass=""
    voicePanel={<div>会话草稿</div>} onCloseVoice={close}
    onVoice={vi.fn()} onMode={vi.fn()} onTasks={vi.fn()} />)
  expect(screen.getByRole('region', { name: '桌宠语音会话' })).toBeTruthy()
  expect(document.getElementById('yuanshu-pet-portal')?.getAttribute('data-voice-open')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: '收起语音面板' }))
  expect(close).toHaveBeenCalledOnce()
  await expandPetWindow(true)
  expect(expandPet).toHaveBeenCalledWith(true)
})

it('桌宠只恢复之前会话对应且仍存在的工作区', () => {
  const workspaceId = brandString<WorkspaceId>('pet-workspace')
  const sessionId = brandString<SessionId>('pet-session')
  const snapshot: WorkspaceSnapshot = {
    items: [{ workspaceId, sessionIds: [sessionId], title: '当前工作区', path: '/current',
      createdAt: '', updatedAt: '' }],
    archivedSessionIds: [], pinnedSessionIds: [], phase: 'ready', state: 'idle', error: null,
  }
  rememberPetWorkspace(snapshot, sessionId)
  expect(petWorkspace(snapshot)).toBe(workspaceId)
  expect(petWorkspace({ ...snapshot, items: [] })).toBeUndefined()
})

it('拖动形象后保存位置，点击形象不触发动作', () => {
  const position = vi.fn()
  const mode = vi.fn()
  const { container } = render(<DesktopPet preferences={{ enabled: true, character: 'cat', position: 'right' }}
    onMode={mode} onTasks={vi.fn()} onVoice={vi.fn()} onPosition={position} />)
  const pet = screen.getByRole('img', { name: '桌面宠物' })
  vi.spyOn(pet, 'getBoundingClientRect').mockReturnValue({ left: 400, top: 200, width: 76, height: 108 } as DOMRect)
  vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 600, height: 400 } as DOMRect)
  fireEvent.pointerDown(pet, { button: 0, pointerId: 1, clientX: 420, clientY: 220 })
  fireEvent.pointerMove(pet, { pointerId: 1, clientX: 220, clientY: 180 })
  fireEvent.pointerUp(pet, { pointerId: 1 })
  fireEvent.click(pet)
  expect(position).toHaveBeenCalledWith({ x: 200 / 524, y: 160 / 318 })
  expect(mode).not.toHaveBeenCalled()
})

it('只提醒逾期或一天内到期的真实未完成待办', () => {
  const now = Date.parse('2026-12-05T10:00:00+08:00')
  const item = (id: string, dueAt: string, done = false): TodoItem => ({ id, dueAt, done,
    title: id, note: null, remindedAt: null, createdAt: '', updatedAt: '' })
  const items = [item('已完成', new Date(now - 1000).toISOString(), true),
    item('明日之后', new Date(now + 90_000_000).toISOString()),
    item('即将到期', new Date(now + 3_600_000).toISOString()),
    item('已逾期', new Date(now - 3_600_000).toISOString())]
  expect(petReminder(items, now)).toEqual({ id: '已逾期', title: '已逾期', overdue: true, count: 2 })
  expect(petReminder(items.slice(0, 2), now)).toBeUndefined()
  expect(openTodoCount(items)).toBe(3)
})

it('桌宠待办目标在窗口切换后只消费一次', () => {
  queuePetTasks()
  expect(localStorage.getItem('yuanshu-pet-navigation-target')).toBe('tasks')
  expect(sessionStorage.getItem('yuanshu-pet-navigation-target')).toBeNull()
  expect(consumePetTasks()).toBe(true)
  expect(consumePetTasks()).toBe(false)
  queuePetTasks()
  clearPetTasks()
  expect(consumePetTasks()).toBe(false)
})
