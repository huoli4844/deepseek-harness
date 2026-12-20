// @vitest-environment jsdom
/** 悬浮问答边界与指针交互测试，不连接模型或后台。 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { fitFloatingAssistant, useFloatingAssistant } from '../src/client/app/use-floating-assistant.ts'
import { FloatingAssistantHandles } from '../src/client/app/FloatingAssistantHandles.tsx'
import { resizeFloatingAssistant } from '../src/client/app/floating-assistant-viewmodel.ts'
import { readFloatingAssistantBounds, saveFloatingAssistantBounds } from '../src/client/app/floating-assistant-source.ts'
import type { FloatingResizeEdge } from '../src/client/app/floating-assistant-model.ts'
import { useAssistantPreferences } from '../src/client/app/assistant-preferences.ts'
import { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { LocaleScope } from '../src/client/shared/locale-context.tsx'
import { en, zh } from '../src/client/core/locales/locales.ts'
const locale = new LocaleRuntime({ emit: () => {} } as never)
locale.register('yuanshu.workbench', { en, zh })
locale.setLocale('zh')
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks() })
it('缩放与拖动均限制在视口内，小窗口不会被最小尺寸撑出边界', () => {
  expect(fitFloatingAssistant({ x: -30, y: 900, width: 900, height: 900 }, 600, 500))
    .toEqual({ x: 8, y: 8, width: 584, height: 484 })
  expect(fitFloatingAssistant({ x: 900, y: 900, width: 1, height: 1 }, 250, 200))
    .toEqual({ x: 8, y: 8, width: 234, height: 184 })
})
function Panel({ enabled = true }: { readonly enabled?: boolean }) {
  const floating = useFloatingAssistant(enabled)
  return <aside data-testid="panel" style={floating.style}>
    <header data-testid="header" onPointerDown={floating.drag}>拖动<button type="button">操作</button></header>
    <LocaleScope locale={locale} namespace="yuanshu.workbench">
      <FloatingAssistantHandles onResize={floating.resize} onKeyboardResize={floating.keyboardResize} />
    </LocaleScope>
  </aside>
}
it('拖动后设置位置，切回嵌入模式不继续应用浮窗尺寸', () => {
  const view = render(<Panel />)
  const event = new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 20, clientY: 20 })
  act(() => { screen.getByTestId('header').dispatchEvent(event) })
  act(() => { window.dispatchEvent(new MouseEvent('pointermove', { clientX: 100, clientY: 80 })) })
  expect(screen.getByTestId('panel').style.position).toBe('fixed')
  act(() => { window.dispatchEvent(new MouseEvent('pointerup')) })
  view.rerender(<Panel enabled={false} />)
  expect(screen.getByTestId('panel').style.position).toBe('')
  fireEvent.click(screen.getByRole('button', { name: '操作' }))
})

it.each<readonly [FloatingResizeEdge, number, number, number, number]>([
  ['n', 100, 130, 500, 370], ['ne', 100, 130, 540, 370], ['e', 100, 100, 540, 400], ['se', 100, 100, 540, 430],
  ['s', 100, 100, 500, 430], ['sw', 140, 100, 460, 430], ['w', 140, 100, 460, 400], ['nw', 140, 130, 460, 370],
])('从 %s 缩放时相对的边保持固定', (edge, x, y, width, height) => {
  expect(resizeFloatingAssistant({ x: 100, y: 100, width: 500, height: 400 }, edge, 40, 30, 1000, 800))
    .toEqual({ x, y, width, height })
})

it('达到最小宽高后停止左上角移动，不挤出屏幕', () => {
  expect(resizeFloatingAssistant({ x: 100, y: 100, width: 500, height: 400 }, 'nw', 10000, 10000, 1000, 800))
    .toEqual({ x: 280, y: 220, width: 320, height: 280 })
})

it('拖动结束持久化，卸载并重新打开后恢复同一位置和尺寸', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 500, 400))
  const first = render(<Panel />)
  act(() => { screen.getByTestId('header').dispatchEvent(new MouseEvent('pointerdown', {
    bubbles: true, button: 0, clientX: 100, clientY: 100,
  })) })
  act(() => { window.dispatchEvent(new MouseEvent('pointermove', { clientX: 180, clientY: 160 })) })
  act(() => { window.dispatchEvent(new MouseEvent('pointerup')) })
  expect(readFloatingAssistantBounds()).toEqual({ x: 180, y: 160, width: 500, height: 400 })
  first.unmount()
  render(<Panel />)
  expect(screen.getByTestId('panel').style.left).toBe('180px')
  expect(screen.getByTestId('panel').style.width).toBe('500px')
})

it('八个边角均可操作，左侧缩放和方向键微调均保存布局', () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 500, 400))
  render(<Panel />)
  expect(screen.getAllByRole('separator')).toHaveLength(8)
  const left = screen.getByRole('separator', { name: '从左边调整智能问答大小' })
  act(() => { left.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 100, clientY: 200 })) })
  act(() => { window.dispatchEvent(new MouseEvent('pointermove', { clientX: 60, clientY: 200 })) })
  act(() => { window.dispatchEvent(new MouseEvent('pointerup')) })
  expect(readFloatingAssistantBounds()).toEqual({ x: 60, y: 100, width: 540, height: 400 })
  fireEvent.keyDown(left, { key: 'ArrowLeft' })
  expect(readFloatingAssistantBounds()).toEqual({ x: 52, y: 100, width: 548, height: 400 })
})

it('损坏的本地布局忽略，换小窗口后恢复尺寸会适配视口', () => {
  localStorage.setItem('yuanshu-workbench-floating-assistant-bounds', '{bad')
  expect(readFloatingAssistantBounds()).toBeUndefined()
  localStorage.setItem('yuanshu-workbench-floating-assistant-bounds', '{"x":0,"y":0,"width":-1,"height":10}')
  expect(readFloatingAssistantBounds()).toBeUndefined()
  saveFloatingAssistantBounds({ x: 10000, y: 10000, width: 10000, height: 10000 })
  render(<Panel />)
  expect(screen.getByTestId('panel').style.left).toBe('8px')
  expect(screen.getByTestId('panel').style.width).toBe(`${window.innerWidth - 16}px`)
})

function Preference() {
  const { preferences } = useAssistantPreferences()
  return <output>{preferences.placement}</output>
}
it('无配置时默认浮窗，明确选择的嵌入模式仍可恢复', () => {
  const view = render(<Preference />)
  expect(screen.getByText('floating')).toBeTruthy()
  view.unmount()
  localStorage.setItem('yuanshu-workbench-assistant-preferences', '{"placement":"embedded"}')
  render(<Preference />)
  expect(screen.getByText('embedded')).toBeTruthy()
})
