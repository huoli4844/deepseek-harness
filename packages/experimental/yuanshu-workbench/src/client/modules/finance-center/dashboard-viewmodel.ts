/** 参考财务看板的合同、付款与关注项统计；只处理已核实的字段。 */
import type { BusinessRecord } from '../../shared/business-collection.ts'
import type { FinanceAttention, FinanceBucket, FinanceRead, FinanceSeries, FinanceSnapshot, FinanceState } from './model.ts'
import { financeMonth } from './dates.ts'

function state(read: FinanceRead<unknown> | undefined): FinanceState { return read?.state ?? 'loading' }
function amount(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : undefined
}
function text(value: unknown): string { return typeof value === 'string' ? value.trim().toLowerCase() : '' }
function group(rows: readonly BusinessRecord[], field: string, amountField?: string): readonly FinanceBucket[] {
  const groups = new Map<string, { count: number; amounts: number[] }>()
  for (const row of rows) {
    const key = text(row[field]) || 'unspecified'
    const previous = groups.get(key) ?? { count: 0, amounts: [] }
    groups.set(key, { count: previous.count + 1, amounts: amountField ? [...previous.amounts, amount(row[amountField]) ?? NaN] : [] })
  }
  return [...groups].sort((a, b) => b[1].count - a[1].count).map(([key, value]) => ({ key, count: value.count,
    ...(amountField && value.amounts.every(Number.isFinite) ? { amount: value.amounts.reduce((sum, item) => sum + item, 0) } : {}) }))
}
function trend(id: FinanceSeries['id'], read: FinanceRead<BusinessRecord> | undefined,
  labels: readonly string[], dateField: string, amountField: string, name: string,
  filter: (row: BusinessRecord) => boolean = () => true): FinanceSeries {
  const base = { id, labels, series: [] } as const
  if (read?.state !== 'ready') return { ...base, state: state(read) }
  const rows = read.rows.filter(filter)
  if (rows.some(row => !financeMonth(row[dateField]) || amount(row[amountField]) === undefined)) {
    return { ...base, state: 'missing' }
  }
  return { ...base, state: 'ready', series: [{ name, values: labels.map(label => rows.filter(row =>
    financeMonth(row[dateField]) === label).reduce((sum, row) => sum + (amount(row[amountField]) ?? 0), 0)) }] }
}
function attention(snapshot: FinanceSnapshot | undefined, currentMonth: string): readonly FinanceAttention[] {
  const requests = snapshot?.requests, projects = snapshot?.projects
  const pending = requests?.state === 'ready' ? requests.rows.filter(row => text(row.status) === 'pending').length : undefined
  const missingProjectAmount = projects?.state === 'ready' && projects.rows.some(row =>
    row.budget?.amount == null || row.cost?.amount == null)
  const exceeded = projects?.state === 'ready' && !missingProjectAmount ? projects.rows.filter(row =>
    (row.cost?.amount ?? 0n) > (row.budget?.amount ?? 0n)).length : undefined
  const costs = projects?.state === 'ready' ? projects.rows.flatMap(row => row.cost?.costs ?? []) : []
  const incompleteCost = projects?.state === 'ready' && (projects.rows.some(row => !row.cost)
    || costs.some(row => !row.month))
  const current = projects?.state === 'ready' && !incompleteCost ? costs.filter(row => row.month === currentMonth)
    .reduce((sum, row) => sum + row.amount, 0n) : undefined
  return [
    { id: 'pendingRequests', state: state(requests), unit: 'records', ...(pending === undefined ? {} : { value: pending }) },
    { id: 'overBudget', state: missingProjectAmount ? 'missing' : state(projects), unit: 'records',
      ...(exceeded === undefined ? {} : { value: exceeded }) },
    { id: 'currentCost', state: incompleteCost ? 'missing' : state(projects), unit: 'yuan',
      ...(current === undefined ? {} : { value: current }) },
  ]
}
/** 合同口径来自合同列表，付款口径只使用状态为 paid 的申请已付金额。 */
export function financeDashboard(snapshot: FinanceSnapshot | undefined, labels: readonly string[]) {
  const contracts = snapshot?.contracts, requests = snapshot?.requests, invoices = snapshot?.invoices
  return {
    contractTrend: trend('contractTrend', contracts, labels.slice(-6), 'created_at', 'total_amount', '合同金额'),
    paymentTrend: trend('paymentTrend', requests, labels.slice(-6), 'payment_date', 'paid_amount', '已付申请金额',
      row => text(row.status) === 'paid'),
    contractStatuses: contracts?.state === 'ready' ? group(contracts.rows, 'status') : [],
    contractTypes: contracts?.state === 'ready' ? group(contracts.rows, 'contract_type') : [],
    requestStatuses: requests?.state === 'ready' ? group(requests.rows, 'status') : [],
    invoiceStatuses: invoices?.state === 'ready' ? group(invoices.rows, 'payment_status') : [],
    requestTypes: requests?.state === 'ready' ? group(requests.rows, 'payment_type', 'apply_amount') : [],
    attention: attention(snapshot, labels.at(-1) ?? ''),
  }
}
