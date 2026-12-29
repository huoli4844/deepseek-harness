/** 财务工作台队列聚合：从已授权快照生成工作项、分组、概览与数据状态提示。 */
import type { ManagementPeriod } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceQueue, FinanceQueueFilter, FinanceQueueKpi, FinanceQueueNotice, FinanceWorkItem } from './finance-queue-model.ts'
import { dateKey, GROUP_LABELS, GROUP_ORDER, money, projectBudgetState, rowNumber, STATE_TEXT, sumApprovedPending, sumCny, text } from './finance-queue-helpers.ts'
import { invoiceItem, paymentItem, payrollItems, projectItem } from './finance-queue-items.ts'
import type { FinanceBoard, FinanceSnapshot, FinanceState } from './model.ts'

/**
 * 由财务快照生成工作台待办队列与顶部概览。
 * @param input - 财务看板、快照、期间与参考日期。
 * @returns 队列工作项、分组、概览、计数与数据状态提示。
 */
export function financeQueue(input: {
  readonly board: FinanceBoard
  readonly snapshot?: FinanceSnapshot | undefined
  readonly month: string
  readonly mode?: ManagementPeriod | undefined
  readonly now?: Date | undefined
}): FinanceQueue {
  const { board, snapshot, month, mode = 'month' } = input
  const today = dateKey((input.now ?? new Date()).toISOString()) ?? ''
  const items: FinanceWorkItem[] = []
  for (const row of board.requests) {
    const status = text(row.status)
    if (status === 'pending') items.push(paymentItem(row, board, 'payment-pending', today, month))
    if (status === 'approved') items.push(paymentItem(row, board, 'payment-approved', today, month))
  }
  for (const row of board.invoices) {
    const status = text(row.payment_status)
    const remaining = rowNumber(row, 'remaining_amount')
    if (status === 'unpaid' || (remaining !== undefined && remaining > 0 && status !== 'paid')) {
      items.push(invoiceItem(row, board, today, month))
    }
  }
  for (const row of board.projects) {
    const state = projectBudgetState(row)
    if (state === 'over') items.push(projectItem(row, true))
    else if (state === 'incomplete'
      && (row.cost?.amount == null || row.budget?.amount == null || row.cost.amount > 0n)) {
      items.push(projectItem(row, false))
    }
  }
  items.push(...payrollItems(snapshot, month, mode))
  const byFilter: Record<FinanceQueueFilter, number> = {
    all: items.length,
    payments: items.filter(item => item.filter === 'payments').length,
    invoices: items.filter(item => item.filter === 'invoices').length,
    projects: items.filter(item => item.filter === 'projects').length,
    payroll: items.filter(item => item.filter === 'payroll').length,
  }
  const groups = GROUP_ORDER.map(key => ({ key, label: GROUP_LABELS[key], items: items.filter(item => item.group === key) }))
    .filter(group => group.items.length > 0)
  const metricState = (id: string): FinanceState => board.metrics.find(item => item.id === id)?.state ?? 'loading'
  const requestState = metricState('requests')
  const invoiceState = metricState('invoices')
  const pending = board.requests.filter(row => text(row.status) === 'pending')
  const approved = board.requests.filter(row => text(row.status) === 'approved')
  const over = board.projects.filter(row => projectBudgetState(row) === 'over')
  const incomplete = board.projects.filter(row => projectBudgetState(row) === 'incomplete')
  const unpaid = board.invoices.filter((row) => {
    const status = text(row.payment_status), remaining = rowNumber(row, 'remaining_amount')
    return status === 'unpaid' || (remaining !== undefined && remaining > 0 && status !== 'paid')
  })
  const pendingAmount = requestState === 'ready' ? sumCny(pending, ['apply_amount']) : undefined
  const approvedPending = requestState === 'ready' ? sumApprovedPending(approved) : undefined
  const unpaidAmount = invoiceState === 'ready' ? sumCny(unpaid, ['invoice_amount', 'total_amount']) : undefined
  const runsState = snapshot?.expenditure?.runs.state ?? 'loading'
  const payrollItemsState = snapshot?.expenditure?.payroll.state ?? 'loading'
  const payrollReady = runsState === 'ready' && payrollItemsState === 'ready'
  const payrollPending = items.filter(item => item.kind === 'payroll-pending').length
  const kpis: FinanceQueueKpi[] = [
    {
      key: 'pending', label: '待审批付款申请', filter: 'payments', focus: 'payment-pending',
      tone: pending.length > 0 ? 'hot' : 'neutral',
      value: requestState === 'ready' ? `${pending.length} 笔` : '— — —',
      detail: requestState !== 'ready' ? STATE_TEXT[requestState]
        : pendingAmount === undefined ? '金额待核实' : money(pendingAmount) ?? '— — —',
    },
    {
      key: 'approved', label: '已审批待付款', filter: 'payments', focus: 'payment-approved',
      tone: approvedPending !== undefined && approvedPending > 0 ? 'hot' : 'neutral',
      value: requestState === 'ready' && approvedPending !== undefined ? money(approvedPending) ?? '— — —' : '— — —',
      detail: requestState !== 'ready' ? STATE_TEXT[requestState] : `${approved.length} 笔已审批申请`,
    },
    {
      key: 'overBudget', label: '成本超预算项目', filter: 'projects', focus: 'project-over',
      tone: over.length > 0 ? 'hot' : 'neutral',
      value: board.projectReadState === 'ready' ? `${over.length} 个` : '— — —',
      detail: board.projectReadState !== 'ready' ? STATE_TEXT[board.projectReadState]
        : incomplete.length > 0 ? `另有 ${incomplete.length} 个项目预算或成本缺失` : '项目预算与累计成本齐备',
      ...(board.projectReadState === 'ready' && (over.length > 0 || incomplete.length > 0)
        ? { targetTab: 'budget' as const, projectFilter: over.length > 0 ? 'over' as const : 'incomplete' as const }
        : {}),
    },
    {
      key: 'unpaidInvoices', label: '未付款发票', filter: 'invoices', focus: 'invoice-unpaid',
      tone: unpaid.length > 0 ? 'hot' : 'neutral',
      value: invoiceState === 'ready' ? `${unpaid.length} 张` : '— — —',
      detail: invoiceState !== 'ready' ? STATE_TEXT[invoiceState]
        : unpaidAmount === undefined ? '金额待核实' : money(unpaidAmount) ?? '— — —',
    },
    {
      key: 'payroll', label: '工资待复核', filter: 'payroll', focus: 'payroll-pending',
      tone: payrollPending > 0 ? 'hot' : 'neutral',
      value: payrollReady ? `${payrollPending} 个` : '— — —',
      detail: !payrollReady ? STATE_TEXT[runsState === 'ready' ? payrollItemsState : runsState]
        : payrollPending > 0 ? '当前期间待复核或待确认批次' : '当前期间暂无待复核批次',
    },
  ]
  const notices: FinanceQueueNotice[] = []
  const addNotice = (key: string, label: string, state: FinanceState | undefined): void => {
    if (state !== undefined && state !== 'ready') notices.push({ key, label, state })
  }
  addNotice('contracts', '合同', metricState('contracts'))
  addNotice('invoices', '发票', invoiceState)
  addNotice('requests', '付款申请', requestState)
  addNotice('projects', '项目预算与成本', board.projectReadState)
  addNotice('payroll', '工资批次', snapshot?.expenditure?.runs.state)
  if (snapshot?.expenditure?.payroll.state !== undefined) addNotice('payroll-items', '工资明细', snapshot.expenditure.payroll.state)
  return { items, groups, kpis, counts: byFilter, notices }
}

/** 将当前工作项上下文与用户问题合并，供财务助手会话使用。 */
export function financeAssistantPrompt(item: FinanceWorkItem, question: string): string {
  return `请基于以下财务工作台对象回答问题或生成核对摘要。\n${item.assistantContext}\n\n问题：${question}`
}

/** 将数据源状态翻译为中文展示文本。 */
export function financeQueueStateLabel(state: FinanceState): string {
  return STATE_TEXT[state]
}
