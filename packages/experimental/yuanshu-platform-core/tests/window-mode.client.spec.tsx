// @vitest-environment jsdom
/** 验证数字人小窗切换和待办筛选，不依赖真实桌面宿主。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { WindowModeSettings } from '../src/client/app/WindowModeSettings.tsx'
import { openTodoCount, petReminder } from '../src/client/app/desktop-pet-reminders.ts'
import { expandPetWindow } from '../src/client/app/desktop-window-mode.ts'
import { createAvatarEnabledStore } from '../src/client/app/avatar-enabled.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
import { zh } from '../src/client/core/locales/locales.ts'
import type { TodoItem } from '../src/client/modules/todos/todos-model.ts'

const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>((text, [name, value]) =>
  text.replace(`{${name}}`, String(value)), strings[key] ?? key)

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); vi.unstubAllGlobals() })

it('设置中的桌面模式选择经预加载桥切换', async () => {
  const set = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('dshDesktop', { windowMode: { set,
    shortcuts: vi.fn().mockResolvedValue({ platform: 'macos', bindings: {
      workbench: 'Command+Alt+1', chat: 'Command+Alt+2', pet: 'Command+Alt+3',
    }, unavailable: [] }),
    setShortcut: vi.fn(), resetShortcut: vi.fn(), recording: vi.fn().mockResolvedValue(undefined) } })
  render(<WindowModeSettings t={t} />)
  fireEvent.click(screen.getByRole('button', { name: '极简对话' }))
  await waitFor(() => { expect(set).toHaveBeenCalledWith('chat') })
  expect(localStorage.getItem('yuanshu-workbench-window-mode')).toBe('chat')
  fireEvent.click(screen.getByRole('button', { name: '数字人小窗' }))
  await screen.findByText('请先在「设置 → 数字人」中开启数字人')
  expect(set).not.toHaveBeenCalledWith('pet')
  createAvatarEnabledStore().set(true)
  fireEvent.click(screen.getByRole('button', { name: '数字人小窗' }))
  await waitFor(() => { expect(set).toHaveBeenCalledWith('pet') })
})

it('数字人默认关闭，启用状态按本机租户保存', () => {
  localStorage.setItem('yuanshu-active-tenant', '11')
  const preference = createAvatarEnabledStore()
  expect(preference.getSnapshot()).toBe(false)
  preference.set(true)
  expect(createAvatarEnabledStore().getSnapshot()).toBe(true)
  localStorage.setItem('yuanshu-active-tenant', '22')
  expect(createAvatarEnabledStore().getSnapshot()).toBe(false)
  localStorage.setItem('yuanshu-active-tenant', '11')
  preference.set(false)
  expect(createAvatarEnabledStore().getSnapshot()).toBe(false)
})

it('数字人小窗通过宿主桥展开面板', async () => {
  const expandPet = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('dshDesktop', { windowMode: { current: 'pet', expandPet } })
  await expandPetWindow(true)
  expect(expandPet).toHaveBeenCalledWith(true)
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
