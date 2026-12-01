// @vitest-environment jsdom
/** 验证标题拖动、边界限制与交互控件隔离，不发出反馈请求。 */
import { useRef } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useFeedbackPanelDrag } from '../src/client/modules/feedback/use-feedback-panel-drag.ts'

function Fixture() {
  const surface = useRef<HTMLDivElement>(null)
  const { panel, position, handlers } = useFeedbackPanelDrag(surface, true)
  return <div ref={surface} data-testid="surface"><section ref={panel} data-testid="panel"
    style={position ? { left: position.x, top: position.y } : undefined}>
    <header data-testid="header" {...handlers}>标题<button>关闭</button></header><textarea aria-label="内容" />
  </section></div>
}
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
it('拖动标题会改变面板位置，超出范围会钳制，按钮和输入不启动拖动', () => {
  vi.stubGlobal('PointerEvent', MouseEvent)
  const capture = vi.fn()
  Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', { configurable: true, value: capture })
  render(<Fixture />)
  const surface = screen.getByTestId('surface'), panel = screen.getByTestId('panel'), header = screen.getByTestId('header')
  Object.defineProperties(surface, { clientWidth: { value: 800 }, clientHeight: { value: 600 } })
  Object.defineProperties(panel, { offsetWidth: { value: 300 }, offsetHeight: { value: 200 } })
  vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
  vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 300, 200))
  fireEvent.pointerDown(header, { button: 0, clientX: 110, clientY: 110 })
  fireEvent.pointerMove(header, { clientX: 210, clientY: 160 })
  expect(panel.style.left).toBe('200px')
  expect(panel.style.top).toBe('150px')
  fireEvent.pointerMove(header, { clientX: 2000, clientY: 2000 })
  expect(panel.style.left).toBe('500px')
  expect(panel.style.top).toBe('400px')
  fireEvent.pointerUp(header)
  capture.mockClear()
  fireEvent.pointerDown(screen.getByRole('button', { name: '关闭' }), { button: 0 })
  fireEvent.pointerDown(screen.getByLabelText('内容'), { button: 0 })
  expect(capture).not.toHaveBeenCalled()
})
