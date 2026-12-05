/** 财务中心纯统计规则：仅汇总已验证金额，缺项不以零代替。 */
import type { FinanceBoard, FinanceMetric, FinanceRead, FinanceSeries, FinanceSnapshot, FinanceState } from './model.ts'
import type { BusinessRecord } from '../../shared/business-collection.ts'
import { financeDashboard } from './dashboard-viewmodel.ts'
import { financeMonth, financeMonths } from './dates.ts'

function state(read: FinanceRead<unknown> | undefined): FinanceState { return read?.state ?? 'loading' }
function sum(values: readonly (bigint | null | undefined)[]): bigint | undefined {
  return values.every(value => value != null) ? values.reduce<bigint>((total, value) => total + value, 0n) : undefined
}
/** 合同金额由完整合同集合汇总；任一金额无法校验时不展示部分总额。 */
function contractAmount(read: FinanceSnapshot['contracts'] | undefined): number | undefined {
  if (read?.state !== 'ready') return undefined
  const values = read.rows.map((row) => {
    const raw = row.total_amount
    if (typeof raw !== 'number' && (typeof raw !== 'string' || !raw.trim())) return undefined
    const value = Number(raw)
    return Number.isFinite(value) && value >= 0 ? value : undefined
  })
  if (!values.every((value): value is number => value !== undefined)) return undefined
  return values.reduce<number>((total, value) => total + value, 0)
}
function metric(id: FinanceMetric['id'], stateValue: FinanceState, unit: FinanceMetric['unit'], value?: bigint | number): FinanceMetric {
  return { id, state: value === undefined && stateValue === 'ready' ? 'missing' : stateValue, unit, ...(value === undefined ? {} : { value }) }
}
function costSeries(snapshot: FinanceSnapshot | undefined, labels: readonly string[]): FinanceSeries {
  const read = snapshot?.projects, base = { id: 'costTrend', labels, series: [] } as const
  if (read?.state !== 'ready') return { ...base, state: state(read) }
  const costs = read.rows.flatMap(row => row.cost?.costs ?? [])
  if (read.rows.some(row => !row.cost) || costs.some(cost => !cost.month)) return { ...base, state: 'missing' }
  return { ...base, state: 'ready', series: [{ name: '实际成本', values: labels.map(label =>
    Number(costs.filter(cost => cost.month === label).reduce((total, cost) => total + cost.amount, 0n)) / 100) }] }
}
function invoiceSeries(read: FinanceRead<BusinessRecord> | undefined, labels: readonly string[]): FinanceSeries {
  const base = { id: 'invoiceTrend', labels, series: [] } as const
  if (read?.state !== 'ready') return { ...base, state: state(read) }
  if (read.rows.some(row => !financeMonth(row.invoice_date))) return { ...base, state: 'missing' }
  return { ...base, state: 'ready', series: [{ name: '发票单数', values: labels.map(label =>
    read.rows.filter(row => financeMonth(row.invoice_date) === label).length) }] }
}
/** 项目比较只列金额齐备的项目；若存在缺失则整图提示数据不完整。 */
function projectSeries(read: FinanceSnapshot['projects'] | undefined): FinanceSeries {
  const base = { id: 'projectComparison', labels: [], series: [] } as const
  if (read?.state !== 'ready') return { ...base, state: state(read) }
  if (read.rows.some(row => row.budget?.amount == null || row.cost?.amount == null)) return { ...base, state: 'missing' }
  const rows = [...read.rows].sort((a, b) => {
    const left = a.budget?.amount ?? 0n, right = b.budget?.amount ?? 0n
    return left === right ? 0 : left > right ? -1 : 1
  }).slice(0, 10)
  return { id: 'projectComparison', state: 'ready', labels: rows.map(row =>
    `${row.name.slice(0, 8)}${row.name.length > 8 ? '…' : ''} · ${row.code.slice(0, 8)}`), series: [
    { name: '预算', values: rows.map(row => Number(row.budget?.amount ?? 0n) / 100) },
    { name: '成本', values: rows.map(row => Number(row.cost?.amount ?? 0n) / 100) },
    { name: '差额', values: rows.map(row => Number((row.budget?.amount ?? 0n) - (row.cost?.amount ?? 0n)) / 100) },
  ] }
}
/** 公司级现金流与利润缺少核实口径，明确留空。 */
export function financeBoard(snapshot: FinanceSnapshot | undefined, now: Date): FinanceBoard {
  const projects = snapshot?.projects, contracts = snapshot?.contracts
  const invoices = snapshot?.invoices, requests = snapshot?.requests
  const rows = projects?.state === 'ready' ? projects.rows : []
  const budget = projects?.state === 'ready' ? sum(rows.map(row => row.budget?.amount)) : undefined
  const cost = projects?.state === 'ready' ? sum(rows.map(row => row.cost?.amount)) : undefined
  const labels = financeMonths(now)
  const dashboard = financeDashboard(snapshot, labels)
  return { projectReadState: state(projects), metrics: [
    metric('contractAmount', state(contracts), 'yuan', contractAmount(contracts)),
    metric('budget', state(projects), 'yuan', budget), metric('cost', state(projects), 'yuan', cost),
    metric('contracts', state(contracts), 'records', contracts?.state === 'ready' ? contracts.rows.length : undefined),
    metric('invoices', state(invoices), 'records', invoices?.state === 'ready' ? invoices.rows.length : undefined),
    metric('requests', state(requests), 'records', requests?.state === 'ready' ? requests.rows.length : undefined),
    metric('revenue', 'unsupported', 'yuan'), metric('cash', 'unsupported', 'yuan'), metric('profit', 'unsupported', 'yuan'),
  ], charts: [dashboard.contractTrend, dashboard.paymentTrend, costSeries(snapshot, labels),
    invoiceSeries(invoices, labels), projectSeries(projects)],
  projects: rows, contracts: contracts?.state === 'ready' ? contracts.rows : [],
  invoices: invoices?.state === 'ready' ? invoices.rows : [],
  requests: requests?.state === 'ready' ? requests.rows : [],
  contractStatuses: dashboard.contractStatuses, contractTypes: dashboard.contractTypes,
  requestStatuses: dashboard.requestStatuses, invoiceStatuses: dashboard.invoiceStatuses,
  requestTypes: dashboard.requestTypes,
  attention: dashboard.attention }
}
