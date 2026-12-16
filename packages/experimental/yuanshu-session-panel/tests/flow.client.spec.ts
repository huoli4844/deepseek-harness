// @vitest-environment jsdom
/** 验证隔离面板流程索引开关的来源校验、按钮上报与状态回放。 */
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'
import { flowToggleScript, observePanelFlowToggle, pushPanelFlowState } from '../src/client/reference/flow.ts'

it('仅接受当前 iframe 的开关点击，卸载后不再转发', () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const onToggle = vi.fn()
  const release = observePanelFlowToggle(frame, onToggle)
  const send = (data: unknown, source = frame.contentWindow) => {
    window.dispatchEvent(new MessageEvent('message', { source, data }))
  }
  try {
    send({ type: 'yuanshu-panel-flow-toggle' }, window)
    send({ type: 'other' })
    expect(onToggle).not.toHaveBeenCalled()
    send({ type: 'yuanshu-panel-flow-toggle' })
    expect(onToggle).toHaveBeenCalledTimes(1)
  } finally {
    release()
    frame.remove()
  }
  send({ type: 'yuanshu-panel-flow-toggle' })
  expect(onToggle).toHaveBeenCalledTimes(1)
})

it('原型按钮点击或按键上报切换请求并阻断头部冒泡，宿主状态刷新按钮外观', () => {
  const page = document.implementation.createHTMLDocument()
  page.body.innerHTML = '<div class="bh"><button type="button" id="flowToggle" aria-pressed="false">开启本体</button></div>'
  const parent = { postMessage: vi.fn() }
  const source = parent as never as MessageEventSource
  const listeners: Array<(event: MessageEvent) => void> = []
  runInNewContext(flowToggleScript, { document: page, parent,
    window: { addEventListener: (_type: string, handler: (event: MessageEvent) => void) => { listeners.push(handler) } } })
  const button = page.getElementById('flowToggle') as HTMLButtonElement
  const header = button.parentElement as HTMLElement
  let bubbled = 0
  header.addEventListener('click', () => { bubbled += 1 })
  button.dispatchEvent(new MouseEvent('click'))
  expect(parent.postMessage).toHaveBeenCalledWith({ type: 'yuanshu-panel-flow-toggle' }, '*')
  expect(bubbled).toBe(0)
  button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  expect(parent.postMessage).toHaveBeenCalledTimes(2)
  // 宿主状态回放刷新外观，非法载荷被忽略。
  listeners[0]?.(new MessageEvent('message', { source, data: { type: 'yuanshu-panel-flow-state', enabled: true } }))
  expect(button.classList.contains('on')).toBe(true)
  expect(button.getAttribute('aria-pressed')).toBe('true')
  expect(button.textContent).toBe('关闭本体')
  listeners[0]?.(new MessageEvent('message', { source, data: { type: 'yuanshu-panel-flow-state', enabled: 'yes' } }))
  listeners[0]?.(new MessageEvent('message', { data: { type: 'yuanshu-panel-flow-state', enabled: true } }))
  expect(button.classList.contains('on')).toBe(true)
  listeners[0]?.(new MessageEvent('message', { source, data: { type: 'yuanshu-panel-flow-state', enabled: false } }))
  expect(button.classList.contains('on')).toBe(false)
  expect(button.getAttribute('aria-pressed')).toBe('false')
  expect(button.textContent).toBe('开启本体')
})

it('状态推送在装载时补发，卸载后释放监听', () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const pushed: unknown[] = []
  const postMessage = vi.fn((message: unknown) => { pushed.push(message) })
  Object.defineProperty(frame, 'contentWindow', { value: { postMessage }, configurable: true })
  try {
    const release = pushPanelFlowState(frame, true)
    expect(postMessage).toHaveBeenCalledWith({ type: 'yuanshu-panel-flow-state', enabled: true }, '*')
    frame.dispatchEvent(new Event('load'))
    expect(postMessage).toHaveBeenCalledTimes(2)
    release()
    frame.dispatchEvent(new Event('load'))
    expect(postMessage).toHaveBeenCalledTimes(2)
  } finally { frame.remove() }
})
