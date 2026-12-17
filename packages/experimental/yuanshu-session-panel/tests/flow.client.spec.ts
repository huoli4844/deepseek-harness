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

it('实时本体标题行内的单个切换按钮上报状态并阻断冒泡，宿主状态刷新按钮外观', () => {
  const page = document.implementation.createHTMLDocument()
  page.body.innerHTML = '<div class="block"><div class="bh"><b>实时本体</b>'
    + '<button type="button" class="flow-toggle" id="flowToggle" data-flow-enabled="false" data-flow-toggle="true" aria-pressed="false" title="打开后，发送对话时检索资料包「本体文件夹」目录内容">打开本体</button></div></div>'
  const parent = { postMessage: vi.fn() }
  const source = parent as never as MessageEventSource
  const listeners: Array<(event: MessageEvent) => void> = []
  runInNewContext(flowToggleScript, { document: page, parent,
    window: { addEventListener: (_type: string, handler: (event: MessageEvent) => void) => { listeners.push(handler) } } })
  const toggle = page.getElementById('flowToggle') as HTMLButtonElement
  const header = toggle.parentElement as HTMLElement
  let bubbled = 0
  header.addEventListener('click', () => { bubbled += 1 })
  expect(toggle.textContent).toBe('打开本体')
  expect(toggle.classList.contains('on')).toBe(false)
  toggle.dispatchEvent(new MouseEvent('click'))
  expect(parent.postMessage.mock.calls).toEqual([
    [{ type: 'yuanshu-panel-flow-set', enabled: true }, '*'],
  ])
  expect(bubbled).toBe(0)
  toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))
  expect(parent.postMessage).toHaveBeenCalledTimes(2)
  // 宿主状态回放刷新按钮外观与文案，非法载荷被忽略。
  listeners[0]?.(new MessageEvent('message', { source, data: { type: 'yuanshu-panel-flow-state', enabled: true } }))
  expect(toggle.classList.contains('on')).toBe(true)
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  expect(toggle.textContent).toBe('关闭本体')
  listeners[0]?.(new MessageEvent('message', { source, data: { type: 'yuanshu-panel-flow-state', enabled: 'yes' } }))
  listeners[0]?.(new MessageEvent('message', { data: { type: 'yuanshu-panel-flow-state', enabled: false } }))
  expect(toggle.classList.contains('on')).toBe(true)
  toggle.dispatchEvent(new MouseEvent('click'))
  expect(parent.postMessage).toHaveBeenLastCalledWith({ type: 'yuanshu-panel-flow-set', enabled: false }, '*')
  listeners[0]?.(new MessageEvent('message', { source, data: { type: 'yuanshu-panel-flow-state', enabled: false } }))
  expect(toggle.classList.contains('on')).toBe(false)
  expect(toggle.getAttribute('aria-pressed')).toBe('false')
  expect(toggle.textContent).toBe('打开本体')
  expect(toggle.getAttribute('data-flow-enabled')).toBe('false')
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
