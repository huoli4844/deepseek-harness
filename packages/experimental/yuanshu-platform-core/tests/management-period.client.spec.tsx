// @vitest-environment jsdom
/** 期间边界和控件交互测试；不连接网络，不生成模拟业务结论。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ManagementPeriodControls } from '../src/client/shared/management/ManagementPeriodControls.tsx'
import { periodMonths, periodContains } from '../src/client/shared/management/period-viewmodel.ts'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import { financeDecisionBoard } from '../src/client/modules/finance-center/decision-viewmodel.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'

afterEach(cleanup)
it('自然半年与全年不会跨年，非法月份不生成范围', () => {
  expect(periodMonths('2026-06', 'half-year')).toEqual(['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06'])
  expect(periodMonths('2026-07', 'half-year')).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'])
  expect(periodMonths('2026-05', 'year')).toHaveLength(12)
  expect(periodContains('2025-12', '2026-01', 'year')).toBe(false)
  expect(periodMonths('2026-13', 'year')).toEqual([])
})
it('按期间同步统计成本和合同趋势，当前预算不被月份筛选', () => {
  const snapshot: FinanceSnapshot = { projects: { state: 'ready', rows: [{ code: 'P', name: '项目', managerName: '', startDate: '', endDate: '',
    budget: { amount: 10000n, committed: null, forecast: null, categories: undefined },
    cost: { amount: 6000n, costs: [
      { amount: 1000n, month: '2026-06', date: '2026-06-30', category: '' },
      { amount: 2000n, month: '2026-07', date: '2026-07-01', category: '' },
      { amount: 3000n, month: '2025-12', date: '2025-12-31', category: '' },
    ] } }] }, contracts: { state: 'ready', rows: [
    { id: 1, created_at: '2026-06-30', total_amount: 10 },
    { id: 2, created_at: '2026-07-01', total_amount: 20 },
    { id: 3, created_at: '2025-12-31', total_amount: 30 },
  ] }, invoices: { state: 'ready', rows: [] }, requests: { state: 'ready', rows: [] } }
  for (const mode of ['month', 'half-year', 'year'] as const) {
    const months = periodMonths('2026-07', mode)
    const board = financeBoard(snapshot, new Date(), months)
    expect(financeDecisionBoard(board, '2026-07', mode).metrics.find(row => row.label === '期间已登记项目成本')).toBeUndefined()
    expect(board.charts.find(row => row.id === 'contractTrend')?.labels).toEqual(months)
    expect(board.charts.find(row => row.id === 'contractTrend')?.series[0]?.values.reduce((a, c) => a + c, 0)).toBe(mode === 'year' ? 30 : 20)
    expect(board.metrics.find(row => row.id === 'budget')?.value).toBe(10000n)
  }
})
it('期间切换、年份和上下半年可编辑，只显示更新时间', () => {
  const onMode = vi.fn(), onMonth = vi.fn()
  const props = { month: '2026-12', mode: 'month' as const, onMode, onMonth, updated: '12:00:00' }
  const view = render(<ManagementPeriodControls {...props} />)
  fireEvent.change(screen.getByRole('combobox', { name: '分析期间' }), { target: { value: 'half-year' } })
  expect(onMode).toHaveBeenCalledWith('half-year')
  view.rerender(<ManagementPeriodControls {...props} mode="half-year" />)
  expect(screen.queryByLabelText('分析月份')).toBeNull()
  fireEvent.change(screen.getByRole('combobox', { name: '分析半年' }), { target: { value: '01' } })
  expect(onMonth).toHaveBeenCalledWith('2026-01')
  fireEvent.change(screen.getByRole('spinbutton', { name: '分析年份' }), { target: { value: '2025' } })
  expect(onMonth).toHaveBeenCalledWith('2025-12')
  expect(screen.getByText('更新于 12:00:00')).toBeTruthy()
  expect(view.container.textContent).not.toContain('当前账号可见范围')
})
