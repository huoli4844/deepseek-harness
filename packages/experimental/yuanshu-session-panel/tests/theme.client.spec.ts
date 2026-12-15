// @vitest-environment jsdom
/** 图表主题回归：Harness 深浅色属性变化触发刷新，卸载后停止观察。 */
import { afterEach, expect, it, vi } from 'vitest'
import { observeChartTheme } from '@deepseek-ai/dsh-yuanshu-doclib/src/client/charts/theme-observer.ts'
afterEach(() => { document.body.removeAttribute('data-ds-dark-theme'); vi.unstubAllGlobals() })
it('切换宿主主题刷新关系图，移除面板后清理观察器', async () => {
  const element = document.createElement('div')
  document.body.append(element)
  vi.stubGlobal('matchMedia', () => ({ addEventListener() {}, removeEventListener() {} }))
  let refresh: FrameRequestCallback | undefined
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { refresh = callback; return 1 })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  const update = vi.fn()
  const release = observeChartTheme(element, update)
  document.body.setAttribute('data-ds-dark-theme', '')
  await Promise.resolve()
  expect(refresh).toBeDefined()
  refresh?.(0)
  expect(update).toHaveBeenCalledTimes(1)
  release()
  refresh = undefined
  document.body.removeAttribute('data-ds-dark-theme')
  await Promise.resolve()
  expect(refresh).toBeUndefined()
  element.remove()
})
