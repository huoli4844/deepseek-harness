/** 财务分析视图模型测试：验证指标档位、C 类待接入占位与下钻标识。 */
import { describe, expect, it } from 'vitest'
import { financeAnalysisView } from '../src/client/modules/finance-center/finance-analysis-viewmodel.ts'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'

function snapshot(): FinanceSnapshot {
  return {
    projects: { state: 'ready', rows: [
      { code: 'P1', name: '项目甲', managerName: '张工', startDate: '', endDate: '',
        budget: { amount: 1_000_000n, categories: undefined, committed: null, forecast: null },
        cost: { amount: 1_200_000n, costs: [] } },
    ] },
    contracts: { state: 'ready', rows: [
      { id: 1, code: 'CT-1', total_amount: '100000', status: 'active', contract_type: 'purchase', created_at: '2026-12-01' },
    ] },
    invoices: { state: 'ready', rows: [
      { id: 2, invoice_no: 'INV-1', invoice_amount: '50000', payment_status: 'unpaid', invoice_date: '2026-12-02' },
    ] },
    requests: { state: 'ready', rows: [
      { id: 3, code: 'PR-1', status: 'pending', apply_amount: '50000', currency: 'CNY', payment_type: 'purchase',
        created_at: '2026-12-03' },
    ] },
  }
}

describe('财务分析视图模型', () => {
  it('公司级营收、利润、现金流、应收账龄与回款率暂未提供，保持占位不填零', () => {
    const view = financeAnalysisView(financeBoard(snapshot(), new Date('2026-12-18T02:00:00+08:00')))
    for (const id of ['revenue', 'cash', 'profit', 'receivableAging', 'collectionRate']) {
      const metric = view.metrics.find(item => item.id === id)
      expect(metric).toMatchObject({ grade: 'C', stateLabel: '暂未提供', value: '— — —' })
      expect(metric?.detailId).toBeUndefined()
      expect(metric?.sourceLabel).toContain('公司级财务汇总')
      expect(metric?.stateLabel).not.toMatch(/[ABC] 类|待接入/u)
    }
  })

  it('已核对的指标与图表展示真实值并可下钻明细', () => {
    const view = financeAnalysisView(financeBoard(snapshot(), new Date('2026-12-18T02:00:00+08:00')))
    const contractAmount = view.metrics.find(item => item.id === 'contractAmount')
    expect(contractAmount).toMatchObject({ grade: 'A', value: '100,000.00', unit: '元', detailId: 'contractAmount' })
    expect(contractAmount?.stateLabel).toBe('已就绪')
    const contracts = view.metrics.find(item => item.id === 'contracts')
    expect(contracts).toMatchObject({ value: '1', unit: '份', detailId: 'contracts' })
    const trend = view.charts.find(item => item.id === 'contractTrend')
    expect(trend?.state).toBe('ready')
    expect(trend?.detailId).toBe('contractTrend')
    expect(trend?.series[0]?.values.at(-1)).toBe(100000)
    const statuses = view.distributions.find(item => item.id === 'contractStatuses')
    expect(statuses?.groups).toEqual([{ key: 'active', label: '执行中', count: 1 }])
  })

  it('数据缺失或受限时不填零，保留来源与状态标签', () => {
    const data: FinanceSnapshot = {
      projects: { state: 'ready', rows: [
        { code: 'P2', name: '项目乙', managerName: '', startDate: '', endDate: '',
          budget: undefined, cost: { amount: 0n, costs: [] } },
      ] },
      contracts: { state: 'ready', rows: [] },
      invoices: { state: 'denied' },
      requests: { state: 'failure' },
    }
    const view = financeAnalysisView(financeBoard(data, new Date('2026-12-18T02:00:00+08:00')))
    const budget = view.metrics.find(item => item.id === 'budget')
    expect(budget?.value).toBe('— — —')
    expect(budget?.stateLabel).toBe('数据不完整')
    const invoices = view.metrics.find(item => item.id === 'invoices')
    expect(invoices).toMatchObject({ value: '— — —', stateLabel: '权限受限' })
    const requests = view.metrics.find(item => item.id === 'requests')
    expect(requests).toMatchObject({ value: '— — —', stateLabel: '读取失败' })
    const attention = view.attention.find(item => item.id === 'incompleteProjects')
    expect(attention).toMatchObject({ value: '1 个', stateLabel: '已就绪' })
    expect(view.charts.find(item => item.id === 'contractTrend')?.stateLabel).toBe('已就绪')
  })

  it('快照未加载时所有图表与指标保持加载占位', () => {
    const view = financeAnalysisView(financeBoard(undefined, new Date('2026-12-18T02:00:00+08:00')))
    expect(view.metrics.filter(item => item.grade === 'A').every(item =>
      item.value === '— — —' && item.stateLabel === '正在加载')).toBe(true)
    expect(view.charts.every(item => item.state === 'loading')).toBe(true)
    expect(view.distributions.every(item => item.groups.length === 0 && item.state === 'loading')).toBe(true)
  })

  it('关注项携带下钻目标，公司级暂未提供项不提供下钻', () => {
    const view = financeAnalysisView(financeBoard(snapshot(), new Date('2026-12-18T02:00:00+08:00')))
    expect(view.attention.find(item => item.id === 'pendingRequests')?.drill).toBe('pending-payments')
    expect(view.attention.find(item => item.id === 'overBudget')?.drill).toBe('over-budget')
    expect(view.attention.find(item => item.id === 'incompleteProjects')?.drill).toBe('incomplete-projects')
    expect(view.attention.find(item => item.id === 'aging')?.drill).toBeUndefined()
  })
})
