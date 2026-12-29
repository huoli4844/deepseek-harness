import { describe, expect, it, vi } from 'vitest'
import { createFinanceSource } from '../src/client/modules/finance-center/source.ts'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'
import { financeProjectsView } from '../src/client/modules/finance-center/finance-projects-viewmodel.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'

const project = { code: 'P001', name: '项目一', managerName: '甲', startDate: '', endDate: '',
  budget: { amount: 10_000n, categories: undefined, committed: null, forecast: null },
  cost: { amount: 4_000n, costs: [{ amount: 4_000n, category: '设备', date: '2026-12-02', month: '2026-12' }] } }

describe('财务中心', () => {
  it('分别统计项目金额和单据数量，不将付款申请当作实付', () => {
    const snapshot: FinanceSnapshot = { projects: { state: 'ready', rows: [project] },
      contracts: { state: 'ready', rows: [{ id: 3, created_at: '2026-12-01', total_amount: 200,
        status: 'active', contract_type: 'sales' }] },
      invoices: { state: 'ready', rows: [{ id: 1, invoice_date: '2026-12-02' }] },
      requests: { state: 'ready', rows: [{ id: 2, apply_amount: '20' }] } }
    const board = financeBoard(snapshot, new Date('2026-12-05T00:00:00Z'))
    expect(board.metrics.map(item => item.value)).toEqual([200, 10_000n, 4_000n, 1, 1, 1, undefined, undefined, undefined])
    expect(board.charts.find(item => item.id === 'contractTrend')?.series[0]?.values.at(-1)).toBe(200)
    expect(board.charts.find(item => item.id === 'invoiceTrend')?.series[0]?.values.at(-1)).toBe(1)
    expect(board.contractTypes).toEqual([{ key: 'sales', count: 1 }])
  })

  it('预算字段缺失时保持缺失状态，不以零代替', () => {
    const snapshot: FinanceSnapshot = { projects: { state: 'ready', rows: [{ ...project, budget: undefined }] },
      contracts: { state: 'ready', rows: [] },
      invoices: { state: 'denied' }, requests: { state: 'failure' } }
    const board = financeBoard(snapshot, new Date('2026-12-05T00:00:00Z'))
    expect(board.metrics[1]?.state).toBe('missing')
    expect(board.metrics[1]?.value).toBeUndefined()
    expect(board.metrics[4]?.state).toBe('denied')
    expect(board.metrics[5]?.state).toBe('failure')
  })

  it('合同金额缺失时不将部分金额显示为项目合同总额', () => {
    const board = financeBoard({ projects: { state: 'ready', rows: [] },
      contracts: { state: 'ready', rows: [{ id: 1, total_amount: '100.25' }, { id: 2 }] },
      invoices: { state: 'ready', rows: [] }, requests: { state: 'ready', rows: [] } }, new Date())
    expect(board.metrics[0]).toMatchObject({ id: 'contractAmount', state: 'missing' })
    expect(board.metrics[0]?.value).toBeUndefined()
  })

  it('项目对比按预算排序给出预算、成本和预算减成本的差额', () => {
    const second = { ...project, code: 'P002', name: '项目二', budget: { ...project.budget, amount: 20_000n },
      cost: { ...project.cost, amount: 25_000n } }
    const board = financeBoard({ projects: { state: 'ready', rows: [project, second] },
      contracts: { state: 'ready', rows: [] }, invoices: { state: 'ready', rows: [] },
      requests: { state: 'ready', rows: [] } }, new Date('2026-12-05T00:00:00Z'))
    const comparison = board.charts.find(item => item.id === 'projectComparison')
    expect(comparison?.labels).toEqual(['项目二 · P002', '项目一 · P001'])
    expect(comparison?.series.map(item => [item.name, item.values])).toEqual([
      ['预算', [200, 100]], ['成本', [250, 40]], ['差额', [-50, 60]],
    ])
  })

  it('单据源失败只影响自身，项目仍可展示', async () => {
    const source = createFinanceSource({ projects: vi.fn().mockResolvedValue([project]),
      read: vi.fn().mockImplementation(async (resource: string) => {
        if (resource === 'invoices') throw new Error('接口失败')
        return { items: [{ id: 2 }], total: 1 }
      }) })
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const result = await source(new AbortController().signal)
      expect(result.projects.state).toBe('ready')
      expect(result.contracts.state).toBe('ready')
      expect(result.invoices.state).toBe('failure')
      expect(result.requests.state).toBe('ready')
    } finally { log.mockRestore() }
  })

  it('合同趋势和付款趋势只使用各自正式字段，并展示申请状态', () => {
    const snapshot: FinanceSnapshot = {
      projects: { state: 'ready', rows: [project] },
      contracts: { state: 'ready', rows: [
        { id: 1, created_at: '2026-11-02', total_amount: '100.25', contract_type: 'sales', status: 'active' },
        { id: 2, created_at: '2026-12-02', total_amount: '80', contract_type: 'purchase', status: 'completed' },
      ] },
      invoices: { state: 'ready', rows: [{ id: 3, invoice_date: '2026-12-02', payment_status: 'unpaid' }] },
      requests: { state: 'ready', rows: [
        { id: 4, status: 'paid', payment_date: '2026-11-03', paid_at: '2026-12-03', paid_amount: '40', apply_amount: '50', payment_type: 'purchase' },
        { id: 5, status: 'pending', apply_amount: '20', payment_type: 'purchase' },
      ] },
    }
    const board = financeBoard(snapshot, new Date('2026-12-05T00:00:00Z'))
    expect(board.charts.find(item => item.id === 'contractTrend')?.series[0]?.values.slice(-2)).toEqual([100.25, 80])
    expect(board.charts.find(item => item.id === 'paymentTrend')?.series[0]?.values.at(-1)).toBe(40)
    expect(board.requestStatuses).toEqual([{ key: 'paid', count: 1 }, { key: 'pending', count: 1 }])
    expect(board.attention[0]?.value).toBe(1)
    expect(board.invoiceStatuses).toEqual([{ key: 'unpaid', count: 1 }])
  })

  it('已付申请缺少付款日期时不生成虚假的零金额趋势', () => {
    const board = financeBoard({ projects: { state: 'ready', rows: [] }, contracts: { state: 'ready', rows: [] },
      invoices: { state: 'ready', rows: [] },
      requests: { state: 'ready', rows: [{ id: 1, status: 'paid', paid_amount: 30 }] } },
    new Date('2026-12-05T00:00:00Z'))
    expect(board.charts.find(item => item.id === 'paymentTrend')?.state).toBe('missing')
  })

  it('预算为零且没有预算分项的项目归为预算或成本缺失，不标记预算正常', () => {
    const zeroBudget = { ...project, code: 'P003', name: '项目三',
      budget: { ...project.budget, amount: 0n },
      cost: { ...project.cost, amount: 0n, costs: [] } }
    const board = financeBoard({ projects: { state: 'ready', rows: [zeroBudget] },
      contracts: { state: 'ready', rows: [] }, invoices: { state: 'ready', rows: [] },
      requests: { state: 'ready', rows: [] } }, new Date('2026-12-05T00:00:00Z'))
    const view = financeProjectsView(board)
    expect(view.items[0]).toMatchObject({ filter: 'incomplete', status: '预算或成本缺失' })
    expect(view.items[0]?.amount).toBeUndefined()
    expect(view.items[0]?.fields.some(field => field.label === '执行率')).toBe(false)
    expect(view.counts).toEqual({ all: 1, over: 0, incomplete: 1, healthy: 0 })
  })
})
