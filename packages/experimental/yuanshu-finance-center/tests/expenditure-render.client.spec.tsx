// @vitest-environment jsdom
/** 财务支出展示回归；验证新页签结构、缺数说明与未接入能力边界。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { FinanceScreen } from '../src/client/modules/finance-center/FinanceScreen.tsx'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import { expenditureBoard } from '../src/client/modules/finance-center/expenditure-viewmodel.ts'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({ ChartView: () => null }))(),
    (async () => ({ RoleBusinessFlow: () => null }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
afterEach(cleanup)

/** 渲染财务工作台并按页签验证支出与工资的独立展示。 */
it('支出统计在支出与工资子页签独立显示，其他页签不混入支出内容', () => {
  render(<FinanceScreen board={financeBoard(undefined, new Date())} loading={false} onDetails={() => {}}
    expenditure={expenditureBoard(undefined, undefined, '2026-12')} />)
  expect(screen.getByRole('tabpanel', { name: '财务工作台' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '支出分类与经营覆盖' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '支出与工资' }))
  expect(screen.getByRole('tabpanel', { name: '支出与工资' })).toBeTruthy()
  expect(screen.getByRole('region', { name: '支出分类与经营覆盖' })).toBeTruthy()
  expect(screen.getAllByText('工资').length).toBeGreaterThan(0)
  expect(screen.getByText('社保／公积金')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '工资批次' }))
  expect(screen.queryByRole('region', { name: '支出分类与经营覆盖' })).toBeNull()
  expect(screen.getByText('工资批次数据尚未就绪')).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '项目预算与成本' }))
  expect(screen.getByRole('tabpanel', { name: '项目预算与成本' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '支出分类与经营覆盖' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '成本过账' }))
  expect(screen.getByRole('tabpanel', { name: '项目预算与成本' })).toBeTruthy()
  expect(screen.getAllByText('暂未开放').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('tab', { name: '单据台账' }))
  expect(screen.getByRole('tabpanel', { name: '单据台账' })).toBeTruthy()
  expect(screen.queryByRole('region', { name: '支出分类与经营覆盖' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '费用报销' }))
  expect(screen.getAllByText('费用报销').length).toBeGreaterThan(0)
  expect(screen.getAllByText('暂未开放').length).toBeGreaterThan(0)
  expect(document.body.textContent).not.toMatch(/B 类|C 类|字段待确认|待接入/u)
})
