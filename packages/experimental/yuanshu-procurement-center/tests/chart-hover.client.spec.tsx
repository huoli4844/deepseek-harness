// @vitest-environment jsdom
/** 验证图表提示跟随鼠标、跨点切换、零值命中、键盘访问及下钻互不干扰。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ChartHover } from '../src/client/shared/ChartHover.tsx'
import { MonthlyChart, DistributionChart, RankingChart } from '../src/client/modules/procurement-center/DashboardCharts.tsx'
import type { DashboardMetric } from '../src/client/modules/procurement-center/dashboard-model.ts'
import { procurementZh } from '../src/client/modules/procurement-center/procurement-locales.ts'
import { purchaseBoardZh } from '../src/client/modules/procurement-center/dashboard-locales.ts'
vi.mock('../src/client/charts/ChartView.tsx', () => ({ ChartView: ({ spec }: { readonly spec: { readonly title: string } }) =>
  <div role="img" aria-label={spec.title} /> }))

const strings: Readonly<Record<string, string>> = { ...procurementZh, ...purchaseBoardZh }
const t = (key: string) => strings[key] ?? key
const metric: DashboardMetric = { id: 'monthlyAmount', amount: true, state: 'ready', rows: [], points: [
  { label: '2026-11', value: 0, rows: [] }, { label: '2026-12', value: 186.1, rows: [] },
] }
afterEach(() => { cleanup(); vi.useRealTimers() })

it('鼠标移到数据后立即展示、移动时更新位置，离开或滚动清除，不解释HTML', () => {
  render(<ChartHover><button data-chart-tip={'<b>金额</b>\n186.10'}>数据</button></ChartHover>)
  const hit = screen.getByText('数据')
  fireEvent.mouseMove(hit, { clientX: 20, clientY: 30 })
  const tip = screen.getByRole('tooltip')
  expect(tip.textContent).toBe('<b>金额</b>\n186.10')
  expect(tip.querySelector('b')).toBeNull()
  expect(tip.style.left).toBe('32px')
  fireEvent.mouseMove(hit, { clientX: 50, clientY: 60 })
  expect(tip.style.left).toBe('62px')
  fireEvent.mouseLeave(hit.parentElement!)
  expect(screen.queryByRole('tooltip')).toBeNull()
  fireEvent.focus(hit)
  expect(screen.getByRole('tooltip')).toBeTruthy()
  fireEvent.blur(hit)
  expect(screen.queryByRole('tooltip')).toBeNull()
  fireEvent.mouseMove(hit, { clientX: 20, clientY: 30 })
  fireEvent.scroll(window)
  expect(screen.queryByRole('tooltip')).toBeNull()
})

it('视口右下角提示向内展开，SVG title与数据标记使用同一提示', () => {
  render(<ChartHover><svg><g><circle data-testid="point" /><title>十二月 · 9.50</title></g></svg></ChartHover>)
  fireEvent.mouseMove(screen.getByTestId('point'), { clientX: window.innerWidth - 10, clientY: window.innerHeight - 10 })
  const tip = screen.getByRole('tooltip')
  expect(tip.textContent).toBe('十二月 · 9.50')
  expect(tip.style.transform).toBe('translate(-100%,-100%)')
})

it('采购趋势只显示图表，不在下方重复显示月份小卡片', () => {
  const pick = vi.fn()
  render(<MonthlyChart metric={metric} t={t} onPoint={pick} />)
  expect(screen.getByRole('img', { name: '含税金额' })).toBeTruthy()
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.queryByText('11月')).toBeNull()
})

it('环图提示显示中文类别、数量和比例，排名提示保留完整名称和金额', () => {
  const { unmount } = render(<DistributionChart metric={{ ...metric, id: 'orderStatus', points: [
    { label: 'approved', value: 2, rows: [] }, { label: 'partial', value: 1, rows: [] },
  ] }} t={t} onPoint={() => {}} />)
  fireEvent.mouseMove(screen.getByRole('button', { name: '已批准 2' }), { clientX: 10, clientY: 10 })
  expect(screen.getByRole('tooltip').textContent).toBe('已批准 · 2 · 66.7%')
  unmount()
  render(<RankingChart metric={{ ...metric, id: 'supplierTop', points: [{ label: '完整供应商名称', value: 186.1, rows: [] }] }}
    t={t} onPoint={() => {}} />)
  fireEvent.mouseMove(screen.getByRole('button'), { clientX: 10, clientY: 10 })
  expect(screen.getByRole('tooltip').textContent).toBe('完整供应商名称 · 186.10')
})
