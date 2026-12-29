/** 财务工作台队列投影测试：验证场景映射、分组、概览与助手上下文。 */
import { describe, expect, it } from 'vitest'
import { financeAssistantPrompt, financeQueue } from '../src/client/modules/finance-center/finance-queue-viewmodel.ts'
import type { FinanceSnapshot } from '../src/client/modules/finance-center/model.ts'
import { financeBoard } from '../src/client/modules/finance-center/viewmodel.ts'

function snapshot(): FinanceSnapshot {
  return {
    projects: { state: 'ready', rows: [
      { code: 'P1', name: '项目甲', managerName: '张工', startDate: '2026-01-01', endDate: '2026-12-31',
        budget: { amount: 1_000_000n, categories: new Map([['材料', 1_000_000n]]), committed: null, forecast: null },
        cost: { amount: 1_200_000n, costs: [{ amount: 1_200_000n, category: '材料', date: '2026-12-01', month: '2026-12' }] } },
      { code: 'P2', name: '项目乙', managerName: '', startDate: '', endDate: '', budget: undefined,
        cost: { amount: 0n, costs: [] } },
    ] },
    contracts: { state: 'ready', rows: [
      { id: 10, code: 'CT-1', total_amount: '100000', status: 'active', contract_type: 'purchase', sign_date: '2026-12-01' },
    ] },
    invoices: { state: 'ready', rows: [
      { id: 20, invoice_no: 'INV-1', invoice_amount: '50000', remaining_amount: '50000', payment_status: 'unpaid',
        invoice_date: '2026-12-02', contract_id: '10', payment_request_id: '30', invoice_type: 'vat' },
    ] },
    requests: { state: 'ready', rows: [
      { id: 30, code: 'PR-1', status: 'pending', apply_amount: '50000', paid_amount: '0', currency: 'CNY',
        payment_type: 'purchase', payment_date: '2026-12-15', created_at: '2026-12-10', contract_id: '10',
        applicant_user_id: 7 },
      { id: 31, code: 'PR-2', status: 'approved', apply_amount: '20000', paid_amount: '5000', currency: 'CNY',
        payment_date: '2026-12-18', created_at: '2026-12-11', approver_user_id: 8 },
      { id: 32, code: 'PR-3', status: 'pending', apply_amount: '8000', payment_date: '2026-12-19', created_at: '2026-12-16' },
    ] },
    expenditure: {
      runs: { state: 'ready', rows: [{ id: 40, run_no: 'PAY-202612', period: '2026-12', run_type: 'MONTHLY', status: 'PENDING_CONFIRM' }] },
      payroll: { state: 'ready', rows: [
        { id: 1, run_id: 40, employee_id: 1, status: 'DRAFT', gross_cents: 100000 },
        { id: 2, run_id: 40, employee_id: 2, status: 'REVIEWED', gross_cents: 200000 },
      ] },
    },
  }
}

function queueFor() {
  const data = snapshot()
  const board = financeBoard(data, new Date('2026-12-18T02:00:00+08:00'))
  return financeQueue({ board, snapshot: data, month: '2026-12', mode: 'month', now: new Date('2026-12-18T02:00:00+08:00') })
}

describe('财务工作台队列', () => {
  it('把付款、发票、预算成本与工资批次聚合为可处理工作项', () => {
    const queue = queueFor()
    expect(queue.items.map(item => item.kind)).toEqual([
      'payment-pending', 'payment-approved', 'payment-pending', 'invoice-unpaid',
      'project-over', 'project-incomplete', 'payroll-pending',
    ])
    expect(queue.counts).toEqual({ all: 7, payments: 3, invoices: 1, projects: 2, payroll: 1 })
    const pending = queue.items.find(item => item.id === 'payment-pending:30')
    expect(pending).toMatchObject({ group: 'overdue', title: '付款申请 PR-1', status: '待审批', amount: '¥50,000.00' })
    expect(pending?.steps.find(step => step.label === '审批')?.state).toBe('current')
    expect(pending?.evidence.map(item => item.title)).toEqual(expect.arrayContaining(['合同 CT-1', '发票 INV-1', '付款申请 PR-1']))
    expect(pending?.fields).toContainEqual({ label: '付款类型', value: '采购' })
    const approved = queue.items.find(item => item.id === 'payment-approved:31')
    expect(approved).toMatchObject({ group: 'today', amount: '¥15,000.00', amountLabel: '剩余应付' })
    const invoice = queue.items.find(item => item.id === 'invoice-unpaid:20')
    expect(invoice).toMatchObject({ group: 'overdue', detailId: 'invoices' })
    expect(invoice?.evidence.map(item => item.title)).toEqual(expect.arrayContaining(['合同 CT-1', '付款申请 PR-1']))
    const over = queue.items.find(item => item.id === 'project-over:P1')
    expect(over).toMatchObject({ amount: '¥2,000.00', amountLabel: '超预算', detailId: 'projectComparison', tab: 'budget' })
    expect(over?.fields).toContainEqual({ label: '执行率', value: '120.0%' })
    const payroll = queue.items.find(item => item.id === 'payroll-pending:40')
    expect(payroll).toMatchObject({ status: '待确认', amount: '¥3,000.00', amountLabel: '应发参考' })
    expect(payroll?.summary).toContain('2 人')
    expect(payroll?.summary).toContain('1 条草稿明细待复核')
  })

  it('顶部概览只汇总可核实的人民币金额，并给出分组与下钻筛选', () => {
    const queue = queueFor()
    expect(queue.kpis).toEqual([
      expect.objectContaining({ key: 'pending', value: '2 笔', detail: '¥58,000.00', filter: 'payments', focus: 'payment-pending' }),
      expect.objectContaining({ key: 'approved', value: '¥15,000.00', detail: '1 笔已审批申请', filter: 'payments', focus: 'payment-approved' }),
      expect.objectContaining({ key: 'overBudget', value: '1 个', detail: '另有 1 个项目预算或成本缺失', filter: 'projects', focus: 'project-over' }),
      expect.objectContaining({ key: 'unpaidInvoices', value: '1 张', detail: '¥50,000.00', filter: 'invoices', focus: 'invoice-unpaid' }),
      expect.objectContaining({ key: 'payroll', value: '1 个', detail: '当前期间待复核或待确认批次', filter: 'payroll', focus: 'payroll-pending' }),
    ])
    expect(queue.groups.map(group => group.key)).toEqual(['overdue', 'today', 'week', 'follow-up'])
    const week = queue.groups.find(group => group.key === 'week')
    expect(week?.items.map(item => item.title)).toEqual(['付款申请 PR-3'])
    const followUp = queue.groups.find(group => group.key === 'follow-up')
    expect(followUp?.items.map(item => item.kind)).toEqual(['project-over', 'project-incomplete', 'payroll-pending'])
    expect(followUp?.items.find(item => item.kind === 'project-incomplete')).toMatchObject({
      title: '项目 项目乙', status: '预算或成本缺失',
    })
  })

  it('数据受限或失败时保留状态提示，不伪造零值', () => {
    const base = snapshot()
    const data: FinanceSnapshot = {
      ...base,
      invoices: { state: 'denied' },
      expenditure: {
        runs: { state: 'failure' },
        payroll: { state: 'ready', rows: [] },
      },
    }
    const board = financeBoard(data, new Date('2026-12-18T02:00:00+08:00'))
    const queue = financeQueue({ board, snapshot: data, month: '2026-12', mode: 'month', now: new Date('2026-12-18T02:00:00+08:00') })
    expect(queue.kpis.find(kpi => kpi.key === 'unpaidInvoices')).toMatchObject({ value: '— — —', detail: '权限受限' })
    expect(queue.kpis.find(kpi => kpi.key === 'payroll')).toMatchObject({ value: '— — —', detail: '读取失败' })
    expect(queue.notices.map(notice => notice.key)).toEqual(expect.arrayContaining(['invoices', 'payroll']))
    expect(queue.notices.find(notice => notice.key === 'payroll')?.state).toBe('failure')
  })

  it('助手提示携带当前工作项上下文', () => {
    const queue = queueFor()
    const pending = queue.items.find(item => item.id === 'payment-pending:30')
    if (pending === undefined) throw new Error('缺少付款申请工作项')
    const prompt = financeAssistantPrompt(pending, '核对合同与发票')
    expect(prompt).toContain('付款申请 PR-1')
    expect(prompt).toContain('合同 CT-1')
    expect(prompt).toContain('核对合同与发票')
  })

  it('零预算且零成本项目不进入日常待办，但概览仍提示预算或成本缺失', () => {
    const zero = { code: 'P3', name: '项目丙', managerName: '', startDate: '', endDate: '',
      budget: { amount: 0n, categories: undefined, committed: null, forecast: null },
      cost: { amount: 0n, costs: [] } }
    const data: FinanceSnapshot = { projects: { state: 'ready', rows: [zero] },
      contracts: { state: 'ready', rows: [] }, invoices: { state: 'ready', rows: [] }, requests: { state: 'ready', rows: [] } }
    const board = financeBoard(data, new Date('2026-12-18T02:00:00+08:00'))
    const queue = financeQueue({ board, snapshot: data, month: '2026-12', mode: 'month', now: new Date('2026-12-18T02:00:00+08:00') })
    expect(queue.items).toEqual([])
    expect(queue.kpis.find(kpi => kpi.key === 'overBudget')).toMatchObject({
      value: '0 个', detail: '另有 1 个项目预算或成本缺失', targetTab: 'budget', projectFilter: 'incomplete',
    })
    const spent = { ...zero, cost: { amount: 500n, costs: [] } }
    const spentData: FinanceSnapshot = { ...data, projects: { state: 'ready', rows: [spent] } }
    const spentBoard = financeBoard(spentData, new Date('2026-12-18T02:00:00+08:00'))
    const spentQueue = financeQueue({ board: spentBoard, snapshot: spentData, month: '2026-12', mode: 'month',
      now: new Date('2026-12-18T02:00:00+08:00') })
    expect(spentQueue.items.map(item => item.kind)).toEqual(['project-incomplete'])
  })
})
