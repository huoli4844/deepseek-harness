// @vitest-environment jsdom
/** 图表实例仅在数据变化时重建，验证工作台时钟更新不会造成画布闪动。 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ChartView } from '../../yuanshu-doclib/src/client/charts/ChartView.tsx'
import type { ChartSpec } from '../../yuanshu-doclib/src/client/charts/model.ts'

const { mountChart } = vi.hoisted(() => ({ mountChart: vi.fn((
  _element: HTMLDivElement, _spec: ChartSpec, _onDataClick?: (index: number) => void,
) => vi.fn()) }))
vi.mock('../../yuanshu-doclib/src/client/charts/chart-runtime.ts', () => ({ mountChart }))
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

it('采购趋势点击回调变化时保持图表实例，并调用最新回调', async () => {
  const spec = { kind: 'line' as const, title: '月度采购金额', data: {
    labels: ['十一月'], series: [{ name: '金额', values: [12] }],
  } }
  const first = vi.fn()
  const latest = vi.fn()
  const view = render(<ChartView spec={spec} onDataClick={first} />)
  await vi.waitFor(() => { expect(mountChart).toHaveBeenCalledTimes(1) })
  view.rerender(<ChartView spec={{ ...spec }} onDataClick={latest} />)
  expect(mountChart).toHaveBeenCalledTimes(1)
  const mountedClick = mountChart.mock.calls[0]?.[2]
  mountedClick?.(0)
  expect(first).not.toHaveBeenCalled()
  expect(latest).toHaveBeenCalledWith(0)
})
