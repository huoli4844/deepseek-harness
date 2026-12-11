// @vitest-environment jsdom
/** 验证祖先主题切换触发画布更新，帧合并及卸载清理，不依赖真实 Canvas。 */
import { afterEach, expect, it, vi } from 'vitest'
import { observeChartTheme } from '../../yuanshu-doclib/src/client/charts/theme-observer.ts'
afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals() })
it('工作台主题属性与祖先样式变化合并更新，不依赖业务数据变更', async () => {
  const workbench = document.createElement('section'), chart = document.createElement('div')
  workbench.append(chart); document.body.append(workbench)
  let frame: FrameRequestCallback | undefined
  vi.stubGlobal('requestAnimationFrame', vi.fn((callback: FrameRequestCallback) => { frame = callback; return 1 }))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('matchMedia', vi.fn(() => ({ addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  const update = vi.fn(), release = observeChartTheme(chart, update)
  workbench.dataset.theme = 'dark'
  workbench.className = 'dark-theme'
  await Promise.resolve()
  expect(requestAnimationFrame).toHaveBeenCalledTimes(1)
  frame?.(0)
  expect(update).toHaveBeenCalledTimes(1)
  workbench.dataset.theme = 'light'
  await Promise.resolve()
  frame?.(1)
  expect(update).toHaveBeenCalledTimes(2)
  release()
  workbench.dataset.theme = 'dark'
  await Promise.resolve()
  expect(requestAnimationFrame).toHaveBeenCalledTimes(2)
})
it('卸载取消待执行重绘，系统主题监听同步释放', async () => {
  const chart = document.createElement('div'); document.body.append(chart)
  vi.stubGlobal('requestAnimationFrame', vi.fn(() => 7))
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  const add = vi.fn(), remove = vi.fn()
  vi.stubGlobal('matchMedia', vi.fn(() => ({ addEventListener: add, removeEventListener: remove })))
  const release = observeChartTheme(chart, vi.fn())
  chart.dataset.theme = 'dark'
  await Promise.resolve()
  release()
  expect(cancelAnimationFrame).toHaveBeenCalledWith(7)
  expect(add).toHaveBeenCalledWith('change', expect.any(Function))
  expect(remove).toHaveBeenCalledWith('change', add.mock.calls[0]?.[1])
})
