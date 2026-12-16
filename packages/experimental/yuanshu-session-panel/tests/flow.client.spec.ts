// @vitest-environment jsdom
/** 验证隔离面板本体检索开关的来源校验、打开/关闭按钮上报与状态回放。 */
import { runInNewContext } from 'node:vm'
import { expect, it, vi } from 'vitest'
import { flowToggleScript, observePanelFlowToggle, pushPanelFlowState } from '../src/client/reference/flow.ts'

it('仅接受当前 iframe 的打开/关闭选择，卸载后不再转发', () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const onSet = vi.fn()
  const release = observePanelFlowToggle(frame, onSet)
  const send = (data: unknown, source = frame.contentWindow) => {
    window.dispatchEvent(new MessageEvent('message', { source, data }))
  }
  try {
    send({ type: 'yuanshu-panel-flow-set', enabled: true }, window)
    send({ type: 'other' })
    send({ type: 'yuanshu-panel-flow-set', enabled: 'yes' })
    expect(onSet).not.toHaveBeenCalled()
    send({ type: 'yuanshu-panel-flow-set', enabled: true })
    send({ type: 'yuanshu-panel-flow-set', enabled: false })
    expect(onSet.mock.calls).toEqual([[true], [false]])
  } finally {
    release()
    frame.remove()
  }
  send({ type: 'yuanshu-panel-flow-set', enabled: true })
  expect(onSet).toHaveBeenCalledTimes(2)
})

it('打开与关闭按钮分别上报本体检索状态并阻断冒泡，宿主状态刷新选中外观', () => {
  const page = document.implementation.createHTMLDocument()
  page.body.innerHTML = '<div class="block"><div class="flow-controls" role="group">'
    + '<button type="button" class="flow-toggle" id="flowOpen" data-flow-enabled="true" aria-pressed="false">打开本体</button>'
    + '<button type="button" class="flow-toggle on" id="flowClose" data-flow-enabled="false" aria-pressed="true">关闭本体</button></div></div>'
  const parent = { postMessage: vi.fn() }
  const source = parent as never as MessageEventSource
  const listeners: Array<(event: MessageEvent) => void> = []
  runInNewContext(flowToggleScript, { document: page, parent,
    window: { addEventListener: (_type: string, handler: (event: MessageEvent) => void) => { listeners.push(handler) } } })
  const open = page.getElementById('flowOpen') as HTMLButtonElement
  const close = page.getElementById('flowClose') as HTMLButtonElement
  const controls = open.parentElement as HTMLElement
  let bubbled = 0
  controls.addEventListener('click', () => { bubbled += 1 })
  open.dispatchEvent(new MouseEvent('click'))
  close.dispatchEvent(new MouseEvent('click'))
  expect(parent.postMessage.mock.calls).toEqual([
    [{ type: 'yuanshu-panel-flow-set', enabled: true }, '*'],
    [{ type: 'yuanshu-panel-flow-set', enabled: false }, '*'],
  ])
  expect(bubbled).toBe(0)
  open.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  close.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
  expect(parent.postMessage).toHaveBeenCalledTimes(4)
  // 宿主状态回放刷新选中外观，非法载荷被忽略。
  listeners[0]?.(new MessageEvent('message', { source, data: { type: 'yuanshu-panel-flow-state', enabled: true } }))
  expect(open.classList.contains('on')).toBe(true)
  expect(open.getAttribute('aria-pressed')).toBe('true')
  expect(close.classList.contains('on')).toBe(false)
  expect(close.getAttribute('aria-pressed')).toBe('false')
  listeners[0]?.(new MessageEvent('message', { source, data: { type: 'yuanshu-panel-flow-state', enabled: 'yes' } }))
  listeners[0]?.(new MessageEvent('message', { data: { type: 'yuanshu-panel-flow-state', enabled: false } }))
  expect(open.classList.contains('on')).toBe(true)
  listeners[0]?.(new MessageEvent('message', { source, data: { type: 'yuanshu-panel-flow-state', enabled: false } }))
  expect(open.classList.contains('on')).toBe(false)
  expect(open.getAttribute('aria-pressed')).toBe('false')
  expect(close.classList.contains('on')).toBe(true)
  expect(close.getAttribute('aria-pressed')).toBe('true')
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
