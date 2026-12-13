// @vitest-environment jsdom
/** AI 入口交互回归：拖动不触发会话、位置恢复和缩窗边界，不连接后台。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useLauncherDrag } from '../src/client/use-launcher-drag.ts'
import { fitLauncher } from '../src/client/launcher-position.ts'
import { readLauncherPosition } from '../src/client/launcher-source.ts'

function Launcher({ launch }: { readonly launch: () => void }) {
  const handlers = useLauncherDrag(launch, true)
  return <button {...handlers}>AI</button>
}
function pointer(button: HTMLElement, type: string, x: number, y: number) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperties(event, { pointerId: { value: 1 }, button: { value: 0 }, isPrimary: { value: true },
    clientX: { value: x }, clientY: { value: y } })
  fireEvent(button, event)
}
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks() })
it('拖动按钮只移动并保存，拖动后的点击不建立会话，普通点击仍可打开', () => {
  const launch = vi.fn()
  render(<Launcher launch={launch} />)
  const button = screen.getByRole('button', { name: 'AI' })
  vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(800, 600, 70, 44))
  Object.defineProperties(button, { setPointerCapture: { value: vi.fn() }, hasPointerCapture: { value: () => false } })
  pointer(button, 'pointerdown', 810, 610)
  pointer(button, 'pointermove', 410, 310)
  pointer(button, 'pointerup', 410, 310)
  fireEvent.click(button)
  expect(button.style.left).toBe('400px')
  expect(button.style.top).toBe('300px')
  expect(readLauncherPosition()).toEqual({ x: 400, y: 300 })
  expect(launch).not.toHaveBeenCalled()
  pointer(button, 'pointerdown', 410, 310)
  pointer(button, 'pointerup', 410, 310)
  fireEvent.click(button)
  expect(launch).toHaveBeenCalledTimes(1)
})
it('重新挂载恢复入口位置，方向键可微调且不打开会话', () => {
  localStorage.setItem('yuanshu-ai-assistant-launcher-position', JSON.stringify({ x: 300, y: 200 }))
  const launch = vi.fn()
  const view = render(<Launcher launch={launch} />)
  fireEvent.keyDown(screen.getByRole('button'), { key: 'ArrowLeft' })
  expect(screen.getByRole('button').style.left).toBe('290px')
  view.unmount()
  render(<Launcher launch={launch} />)
  expect(screen.getByRole('button').style.left).toBe('290px')
  expect(launch).not.toHaveBeenCalled()
})
it('缩小窗口约束完整按钮在屏幕内，损坏配置不会破坏默认入口', () => {
  expect(fitLauncher({ x: 900, y: -50 }, 500, 400, 70, 44)).toEqual({ x: 430, y: 0 })
  localStorage.setItem('yuanshu-ai-assistant-launcher-position', '{broken')
  expect(readLauncherPosition()).toBeUndefined()
})
