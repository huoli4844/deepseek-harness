/** 财务决策规则测试；验证预算风险、混币种、审批与现金口径边界。 */
import { expect, it } from 'vitest'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import { financeDecisionBoard } from '../src/client/modules/finance-center/decision-viewmodel.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'

function snapshot(): FinanceSnapshot {
  return { projects: { state: 'ready', rows: [{ code: 'P1', name: '项目甲', managerName: '负责人', startDate: '', endDate: '',
    budget: { amount: 10000n, committed: null, forecast: null, categories: undefined },
    cost: { amount: 12000n, costs: [{ amount: 12000n, date: '2026-12-01', month: '2026-12', category: '材料' }] } }] },
  contracts: { state: 'ready', rows: [] }, invoices: { state: 'ready', rows: [] }, requests: { state: 'ready', rows: [
    { id: 1, status: 'pending', apply_amount: '10.01', currency: 'CNY' },
    { id: 2, status: 'approved', apply_amount: '20.01', currency: 'CNY' },
    { id: 3, status: 'paid', apply_amount: 100, currency: 'CNY' },
  ] } }
}
it('预算风险按当前快照，已付申请不进入待审批金额', () => {
  const result = financeDecisionBoard(financeBoard(snapshot(), new Date()), '2026-12')
  expect(result.metrics.find(row => row.label === '期间已登记项目成本')).toBeUndefined()
  expect(result.metrics.find(row => row.label === '已识别超预算项目')?.value).toBe('1')
  expect(result.projects[0]?.cells).toMatchObject({ variance: 20, utilization: 120, issue: '成本已超预算' })
  expect(result.payments).toHaveLength(2)
  expect(result.report).toContain('预算差额不等于利润')
})
it('不同币种不得相加，也不把审批金额当成实际待付款', () => {
  const data = snapshot()
  const result = financeDecisionBoard(financeBoard({ ...data, requests: { state: 'ready', rows: [
    { id: 1, status: 'approved', apply_amount: 100, currency: 'USD' },
  ] } }, new Date()), '2026-12')
  expect(result.metrics.find(row => row.label === '已审批申请金额')?.value).toBe('— — —')
  expect(result.payments[0]?.cells.currency).toBe('USD')
  expect(result.metrics.find(row => row.label === '已审批申请金额')?.hint).toContain('非待支付余额')
})
it('不展示月度成本合计，缺失预算不算零预算超支', () => {
  const data = snapshot()
  const result = financeDecisionBoard(financeBoard({ ...data, projects: { state: 'ready', rows: [{
    code: 'P2', name: '项目乙', managerName: '', startDate: '', endDate: '', budget: undefined,
    cost: { amount: 1000n, costs: [{ amount: 1000n, date: null, month: null, category: '' }] },
  }] } }, new Date()), '2026-12')
  expect(result.metrics[0]?.value).toBe('0')
  expect(result.metrics.find(row => row.label === '期间已登记项目成本')).toBeUndefined()
  expect(result.projects[0]?.cells.issue).toBe('预算或成本待补齐')
})
