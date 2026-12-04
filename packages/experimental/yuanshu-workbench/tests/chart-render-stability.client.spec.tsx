// @vitest-environment jsdom
/** 图表实例仅在数据变化时重建，验证工作台时钟更新不会造成画布闪动。 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ChartView } from '../src/client/charts/ChartView.tsx'

const { mountChart } = vi.hoisted(() => ({ mountChart: vi.fn(() => vi.fn()) }))
vi.mock('../src/client/charts/chart-runtime.ts', () => ({ mountChart }))
afterEach(() => { cleanup(); mountChart.mockClear() })

it('相同业务数据的新对象不重新挂载图表，变化时才重建', async () => {
  const first = { kind: 'line' as const, title: '月度趋势', data: {
    labels: ['一月', '二月'], series: [{ name: '数量', values: [1, 2] }],
  } }
  const view = render(<ChartView spec={first} />)
  await vi.waitFor(() => { expect(mountChart).toHaveBeenCalledTimes(1) })
  view.rerender(<ChartView spec={{ ...first, data: { ...first.data } }} />)
  expect(mountChart).toHaveBeenCalledTimes(1)
  view.rerender(<ChartView spec={{ ...first, data: { ...first.data,
    series: [{ name: '数量', values: [1, 3] }] } }} />)
  await vi.waitFor(() => { expect(mountChart).toHaveBeenCalledTimes(2) })
})
