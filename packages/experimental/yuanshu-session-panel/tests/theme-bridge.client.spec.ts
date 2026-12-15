// @vitest-environment jsdom
/** 隔离面板外观同步回归：只发送主题值，切换后更新，卸载停止监听。 */
import { expect, it, vi } from 'vitest'
import { observePanelTheme } from '../src/client/reference/theme.ts'
it('初次加载和宿主主题变化均同步外观，卸载停止更新', async () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  if (!frame.contentWindow) throw new Error('测试 iframe 未创建')
  const send = vi.spyOn(frame.contentWindow, 'postMessage')
  const release = observePanelTheme(frame)
  expect(send).toHaveBeenCalled()
  const message: unknown = send.mock.calls[0]?.[0]
  expect(message).toMatchObject({ type: 'yuanshu-panel-theme', values: { '--sh': 'none' } })
  send.mockClear()
  document.body.setAttribute('data-ds-dark-theme', '')
  await Promise.resolve()
  expect(send).toHaveBeenCalled()
  release()
  send.mockClear()
  document.body.removeAttribute('data-ds-dark-theme')
  await Promise.resolve()
  expect(send).not.toHaveBeenCalled()
  frame.remove()
})
