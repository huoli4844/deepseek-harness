// @vitest-environment jsdom
/** 工作台桌宠应只作为现有对话入口，并持久化用户选择。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { DesktopPet } from '../src/client/app/DesktopPet.tsx'
import { DesktopPetSettings } from '../src/client/app/DesktopPetSettings.tsx'
import { readDesktopPetPreferences } from '../src/client/app/desktop-pet.ts'
import { petReminder } from '../src/client/app/desktop-pet-reminders.ts'
import type { TodoItem } from '../src/client/modules/todos/todos-model.ts'

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  })
})
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

it('默认关闭，开启后点击形象调用现有对话入口', () => {
  const talk = vi.fn()
  const value = readDesktopPetPreferences()
  const view = render(<DesktopPet preferences={value} onTalk={talk} />)
  expect(screen.queryByRole('button', { name: /对话/u })).toBeNull()
  view.rerender(<DesktopPet preferences={{ ...value, enabled: true }} onTalk={talk} />)
  fireEvent.click(screen.getByRole('button', { name: '与小猫对话' }))
  expect(talk).toHaveBeenCalledTimes(1)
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

it('拖动后保存位置且不会打开对话，随后单击仍可对话', () => {
  const talk = vi.fn()
  const position = vi.fn()
  const { container } = render(<DesktopPet preferences={{ enabled: true, character: 'cat', position: 'right' }}
    onTalk={talk} onPosition={position} />)
  const pet = screen.getByRole('button', { name: '与小猫对话' })
  vi.spyOn(pet, 'getBoundingClientRect').mockReturnValue({ left: 400, top: 200, width: 76, height: 108 } as DOMRect)
  vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 600, height: 400 } as DOMRect)
  fireEvent.pointerDown(pet, { button: 0, pointerId: 1, clientX: 420, clientY: 220 })
  fireEvent.pointerMove(pet, { pointerId: 1, clientX: 220, clientY: 180 })
  fireEvent.pointerUp(pet, { pointerId: 1 })
  fireEvent.click(pet)
  expect(position).toHaveBeenCalledWith({ x: 200 / 524, y: 160 / 292 })
  expect(talk).not.toHaveBeenCalled()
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
})
