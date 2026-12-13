// @vitest-environment jsdom
/** 财务支出展示回归；验证隐藏旧面板、保留缺数说明和统计期间。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { FinanceScreen } from '../src/client/modules/finance-center/FinanceScreen.tsx'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import { expenditureBoard } from '../src/client/modules/finance-center/expenditure-viewmodel.ts'
vi.mock('../src/client/charts/ChartView.tsx', () => ({ ChartView: () => null }))
afterEach(cleanup)
it('支出仅在独立标签显示，概览预算和单据不混入支出内容', () => {
  render(<FinanceScreen board={financeBoard(undefined, new Date())} loading={false} onDetails={() => {}}
    expenditure={expenditureBoard(undefined, undefined, '2026-12')} />)
  expect(screen.queryByRole('region', { name: '公司支出分析' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '本月支出' }))
  expect(screen.getByRole('tabpanel', { name: '本月支出' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '公司支出分析' })).toBeTruthy()
  expect(screen.queryByText('月度发票单数')).toBeNull()
  expect(screen.getByText('2026-12 本月支出')).toBeTruthy()
  expect(screen.getByText('工资')).toBeTruthy()
  expect(screen.getByText('社保／公积金')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '预算与成本' }))
  expect(screen.queryByText('月度项目成本')).toBeNull()
  expect(screen.queryByRole('region', { name: '公司支出分析' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '合同与单据' }))
  expect(screen.queryByRole('region', { name: '付款行动清单' })).toBeNull()
})
