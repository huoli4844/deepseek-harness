// @vitest-environment jsdom
/** 主题桥接验证：同源监控页跟随宿主，卸载后释放监听且不改变业务布局。 */
import { afterEach, expect, it } from 'vitest'
import { observeFrameTheme } from '../src/client/frame-theme.ts'

afterEach(() => { document.body.replaceChildren(); document.body.removeAttribute('data-ds-dark-theme') })

it('首次加载、主题切换与重载均同步，卸载后停止同步', async () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const stop = observeFrameTheme(frame)
  const root = frame.contentDocument!.documentElement
  expect(root.dataset.harnessTheme).toBe('light')
  expect(root.style.getPropertyValue('--host-text')).not.toBe('')
  expect(root.style.width).toBe('')
  document.body.setAttribute('data-ds-dark-theme', '')
  await Promise.resolve()
  expect(root.dataset.harnessTheme).toBe('dark')
  root.removeAttribute('data-harness-theme')
  frame.dispatchEvent(new Event('load'))
  expect(root.dataset.harnessTheme).toBe('dark')
  stop()
  document.body.removeAttribute('data-ds-dark-theme')
  await Promise.resolve()
  expect(root.dataset.harnessTheme).toBe('dark')
})
