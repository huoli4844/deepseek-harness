// @vitest-environment jsdom
/** 主题色解析回归：使用浏览器计算后的颜色，避免向画布传递light-dark表达式，读取后释放临时节点。 */
import { afterEach, expect, it, vi } from 'vitest'
import { withChartColors } from '../../yuanshu-doclib/src/client/charts/theme-colors.ts'
afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren() })
it('采用当前主题计算的颜色，浅深切换重新解析，不返回原始变量表达式', () => {
  const root = document.createElement('div'); document.body.append(root)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  let color = 'rgb(255, 255, 255)'
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
    expect(element.parentElement).toBe(root)
    expect(element.getAttribute('style')).toContain('var(--dsw-alias-bg-primary')
    const style = document.createElement('span').style; style.color = color
    return style
  })
  expect(withChartColors(root, read => read('--dsw-alias-bg-primary'))).toBe('rgb(255, 255, 255)')
  expect(root.childElementCount).toBe(0)
  color = 'rgb(15, 25, 40)'
  expect(withChartColors(root, read => read('--dsw-alias-bg-primary'))).toBe('rgb(15, 25, 40)')
  expect(root.childElementCount).toBe(0)
})
it('颜色消费失败也释放临时节点，不污染图谱布局', () => {
  const root = document.createElement('div'); document.body.append(root)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  expect(() => withChartColors(root, () => { throw new Error('消费失败') })).toThrow('消费失败')
  expect(root.childElementCount).toBe(0)
})
