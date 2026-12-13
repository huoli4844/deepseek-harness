// @vitest-environment jsdom
/** 右栏导航边界：只接受当前面板来源和三个固定内部目标，卸载释放监听。 */
import { expect, it, vi } from 'vitest'
import { observePanelNavigation, panelNavigationScript } from '../src/client/reference/navigation.ts'
it('合法导航跳转内部页面，其他来源与任意目标不触发', () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const navigate = vi.fn()
  window.addEventListener('yuanshu-operations-navigate', navigate)
  const release = observePanelNavigation(frame)
  for (const target of ['analysis', 'overview', 'risk']) {
    window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, data: { type: 'yuanshu-panel-navigate', target } }))
  }
  expect(navigate).toHaveBeenCalledTimes(3)
  window.dispatchEvent(new MessageEvent('message', { source: window, data: { type: 'yuanshu-panel-navigate', target: 'risk' } }))
  window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, data: { type: 'yuanshu-panel-navigate', target: 'https://example.com' } }))
  expect(navigate).toHaveBeenCalledTimes(3)
  release()
  window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, data: { type: 'yuanshu-panel-navigate', target: 'risk' } }))
  expect(navigate).toHaveBeenCalledTimes(3)
  window.removeEventListener('yuanshu-operations-navigate', navigate)
  frame.remove()
})
it('三个标题支持点击与键盘进入对应页面', () => {
  expect(panelNavigationScript).toContain("['analysis','overview','risk']")
  expect(panelNavigationScript).toContain("event.key==='Enter'")
  expect(panelNavigationScript).toContain("setAttribute('tabindex','0')")
})
