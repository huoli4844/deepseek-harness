/** 采购看板纯计算：使用统一租户全集、精确分金额及关联去重，不依赖 React 或网络。 */
import type { ReadResult } from './model.ts'
import type { DashboardMetric, DashboardPoint, DashboardModel, ProcurementDashboardData, ProcurementRecord, ProcurementPeriod } from './dashboard-model.ts'
import { procurementDate } from './viewmodel.ts'

/** 精确到分读取已核实的金额字段；空值、超精度与超安全范围不补零。 */
export function moneyCents(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined
  const match = /^(\d+)(?:\.(\d{1,2}))?$/u.exec(String(value))
  if (!match) return undefined
  const cents = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(cents) ? cents : undefined
}

function text(row: ProcurementRecord, key: string): string { return typeof row[key] === 'string' ? row[key] : '' }
function id(value: unknown): string | undefined {
  return (typeof value === 'number' && Number.isSafeInteger(value) && value > 0 || typeof value === 'string' && /^[1-9]\d*$/u.test(value))
    ? String(value) : undefined
}
function rows(result: ReadResult<readonly ProcurementRecord[]> | undefined) { return result?.state === 'ready' ? result.data : undefined }
function valid(row: ProcurementRecord) { return !row.deleted_at && row.status !== 'cancelled' }
function date(row: ProcurementRecord, key: string) { return procurementDate(text(row, key)) }
function cents(row: ProcurementRecord): number | undefined {
  const net = moneyCents(row.total_amount), tax = moneyCents(row.tax_amount)
  return net === undefined || tax === undefined || !Number.isSafeInteger(net + tax) ? undefined : net + tax
}
function sum(values: readonly (number | undefined)[]): number | undefined {
  if (values.some(value => value === undefined)) return undefined
  const result = values.reduce<number>((total, value) => total + (value ?? 0), 0)
  return Number.isSafeInteger(result) ? result : undefined
}
function state(results: readonly (ReadResult<unknown> | undefined)[]): DashboardMetric['state'] {
  if (results.some(result => !result)) return 'loading'
  if (results.some(result => result?.state === 'denied')) return 'denied'
  return results.some(result => result?.state !== 'ready') ? 'failure' : 'ready'
}
function metric(key: string, results: readonly (ReadResult<unknown> | undefined)[], points: readonly DashboardPoint[] | undefined,
  records: readonly ProcurementRecord[] = [], amount = false): DashboardMetric {
  return { id: key, state: state(results) === 'ready' && points === undefined ? 'incomplete' : state(results), points, rows: records, amount }
}
function groups(records: readonly ProcurementRecord[], field: string) {
  const map = new Map<string, ProcurementRecord[]>()
  for (const row of records) {
    const key = text(row, field) || 'unknown'
    map.set(key, [...(map.get(key) ?? []), row])
  }
  return [...map].map(([label, records]) => ({ label, value: records.length, rows: records }))
}
function countRisk(key: string, result: ReadResult<readonly ProcurementRecord[]> | undefined,
  records: readonly ProcurementRecord[] | undefined): DashboardMetric {
  return { ...metric(key, [result], records ? [] : undefined, records), value: records?.length }
}

/** 北京时间最近六个自然月；当前月为截至当前时点。 */
export function procurementMonths(now: Date, period: ProcurementPeriod = 'six-months'): readonly string[] {
  const today = procurementDate(now.toISOString())
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7))
  const length = period === 'year' ? month : 6
  const first = period === 'year' ? 0 : month - 6
  return Array.from({ length }, (_, i) => {
    const value = new Date(Date.UTC(year, first + i, 1))
    return `${value.getUTCFullYear()}-${String(value.getUTCMonth() + 1).padStart(2, '0')}`
  })
}

function months(records: readonly ProcurementRecord[], labels: readonly string[], amount: boolean): readonly DashboardPoint[] | undefined {
  if (records.some(row => date(row, 'order_date') === '— — —')) return undefined
  const points: DashboardPoint[] = []
  for (const label of labels) {
    const selected = records.filter(row => date(row, 'order_date').slice(0, 7) === label)
    const total = amount ? sum(selected.map(cents)) : selected.length
    if (total === undefined) return undefined
    points.push({ label, value: amount ? total / 100 : total, rows: selected })
  }
  return points
}

function supplierRanking(records: readonly ProcurementRecord[]): readonly DashboardPoint[] | undefined {
  const map = new Map<string, { label: string; records: ProcurementRecord[] }>()
  for (const row of records) {
    const supplier = id(row.supplier_id)
    if (!supplier || !text(row, 'supplier_name')) return undefined
    const group = map.get(supplier) ?? { label: text(row, 'supplier_name'), records: [] }
    group.records.push(row); map.set(supplier, group)
  }
  const points: DashboardPoint[] = []
  for (const group of map.values()) {
    const total = sum(group.records.map(cents))
    if (total === undefined) return undefined
    points.push({ label: group.label, value: total / 100, rows: group.records })
  }
  return points.sort((a, b) => b.value - a.value)
}

function materials(records: readonly ProcurementRecord[]): readonly DashboardPoint[] | undefined {
  const map = new Map<string, { label: string; amount: number; records: ProcurementRecord[] }>()
  for (const row of records) {
    if (!Array.isArray(row.items)) return undefined
    let itemNet = 0, itemTax = 0
    const rawItems: readonly unknown[] = row.items
    for (const raw of rawItems) {
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined
      const item: ProcurementRecord = { ...raw }
      const net = moneyCents(item.amount), rate = Number(item.tax_rate)
      if (net === undefined || item.tax_rate == null || !Number.isFinite(rate) || rate < 0) return undefined
      const tax = Math.round(net * rate / 100)
      if (!Number.isSafeInteger(tax) || !Number.isSafeInteger(itemNet + net) || !Number.isSafeInteger(itemTax + tax)) return undefined
      itemNet += net; itemTax += tax
      const materialId = id(item.material_id), code = text(item, 'material_code')
      const key = materialId ? `id:${materialId}` : code ? `code:${code}` : ''
      if (!key || !text(item, 'material_name')) return undefined
      const group = map.get(key) ?? { label: text(item, 'material_name'), amount: 0, records: [] }
      if (!Number.isSafeInteger(group.amount + net + tax)) return undefined
      group.amount += net + tax
      group.records.push({ ...item, order_code: row.code, gross_amount: (net + tax) / 100 })
      map.set(key, group)
    }
    // 明细税额必须与订单头对账，不能把不同税口径的金额放进同一个排行。
    if (itemNet !== moneyCents(row.total_amount) || itemTax !== moneyCents(row.tax_amount)) return undefined
  }
  return [...map.values()].map(group => ({ label: group.label, value: group.amount / 100, rows: group.records }))
    .sort((a, b) => b.value - a.value)
}

function conversion(data: ProcurementDashboardData | undefined): DashboardMetric {
  const pr = rows(data?.requisitions)?.filter(valid), po = rows(data?.orders)?.filter(valid)
  const cp = rows(data?.comparisons), arrivals = rows(data?.arrivals)
  const results = [data?.requisitions, data?.orders, data?.comparisons, data?.arrivals]
  if (!pr || !po || !cp || !arrivals) return metric('conversion', results, undefined)
  const byId = new Map(pr.map(row => [id(row.id), row]))
  const compared = new Set(cp.filter(valid).map(row => id(row.pr_id)).filter(key => key && byId.has(key)))
  const ordered = new Set(po.map(row => id(row.pr_id)).filter(key => key && byId.has(key)))
  const arrivedPo = new Set(arrivals.map(row => id(row.po_id)).filter(Boolean))
  const arrived = new Set(po.filter(row => arrivedPo.has(id(row.id))).map(row => id(row.pr_id)).filter(key => key && byId.has(key)))
  const select = (set: ReadonlySet<string | undefined>) => pr.filter(row => set.has(id(row.id)))
  return metric('conversion', results, [
    { label: 'requisitions', value: pr.length, rows: pr },
    { label: 'compared', value: compared.size, rows: select(compared) },
    { label: 'ordered', value: ordered.size, rows: select(ordered) },
    { label: 'arrived', value: arrived.size, rows: select(arrived) },
  ], pr)
}

// 未税金额直接读取订单头 total_amount，不复用含税口径 net+tax，也不补齐缺失税额。
function netAmountMetric(result: ReadResult<readonly ProcurementRecord[]> | undefined,
  records: readonly ProcurementRecord[] | undefined, labels: readonly string[]): DashboardMetric {
  const base = state([result])
  if (base !== 'ready') return { id: 'netAmount', state: base, points: undefined, rows: [], amount: true }
  if (records === undefined || records.some(row => date(row, 'order_date') === '— — —')) {
    return { id: 'netAmount', state: 'incomplete', points: undefined, rows: [], amount: true }
  }
  const allowed = new Set(labels)
  const selected = records.filter(row => allowed.has(date(row, 'order_date').slice(0, 7)))
  const total = sum(selected.map(row => moneyCents(row.total_amount)))
  if (total === undefined) return { id: 'netAmount', state: 'incomplete', points: undefined, rows: [], amount: true }
  return { id: 'netAmount', state: 'ready', points: [], rows: selected, value: total / 100, amount: true }
}

// 待审批为 pending，待转订单按已批准 approved 统计；草稿不混入该项。
function toBeConvertedMetric(result: ReadResult<readonly ProcurementRecord[]> | undefined,
  records: readonly ProcurementRecord[] | undefined): DashboardMetric {
  const base = state([result])
  if (base !== 'ready') return { id: 'toBeConverted', state: base, points: undefined, rows: [] }
  if (records === undefined) return { id: 'toBeConverted', state: 'incomplete', points: undefined, rows: [] }
  const selected = records.filter(row => row.status === 'pending' || row.status === 'approved')
  return { id: 'toBeConverted', state: 'ready', points: [], rows: selected, value: selected.length }
}

function delivery(result: ReadResult<readonly ProcurementRecord[]> | undefined): DashboardMetric {
  const completed = rows(result)?.filter(row => valid(row) && row.status === 'completed')
  if (!completed) return metric('delivery', [result], undefined)
  const eligible = completed.filter(row => date(row, 'promised_date') !== '— — —' && date(row, 'actual_delivery_date') !== '— — —')
  const onTime = eligible.filter(row => date(row, 'actual_delivery_date') <= date(row, 'promised_date'))
  return { ...metric('delivery', [result], [], eligible), percent: true, denominator: eligible.length,
    value: eligible.length ? onTime.length / eligible.length * 100 : undefined,
    excluded: completed.length - eligible.length,
    points: [{ label: 'onTime', value: onTime.length, rows: onTime },
      { label: 'late', value: eligible.length - onTime.length, rows: eligible.filter(row => !onTime.includes(row)) }] }
}

/** 将各独立读取结果转换为全局图表与风险；不因下方订单搜索改变统计范围。 */
export function procurementDashboard(data: ProcurementDashboardData | undefined, now = new Date(), period: ProcurementPeriod = 'six-months'): DashboardModel {
  const po = rows(data?.orders)?.filter(valid), details = rows(data?.details)?.filter(valid)
  const pr = rows(data?.requisitions)?.filter(valid), suppliers = rows(data?.suppliers)
  const cp = rows(data?.comparisons)
  const today = procurementDate(now.toISOString())
  const day = (value: string) => Date.parse(`${value}T00:00:00+08:00`)
  const pending = pr?.filter(row => row.status === 'pending')
  const cutoff = day(today) - 3 * 86400000
  const overdueApproval = pending?.filter(row => day(date(row, 'created_at')) < cutoff)
  const oldDrafts = pr?.filter(row => row.status === 'draft' && day(date(row, 'created_at')) < cutoff)
  const due = details?.filter(row => ['confirmed', 'shipping', 'partial', 'approved'].includes(text(row, 'status'))
    && date(row, 'promised_date') !== '— — —' && day(date(row, 'promised_date')) >= day(today)
    && day(date(row, 'promised_date')) <= day(today) + 7 * 86400000)
  const overdue = po?.filter(row => row.is_overdue === true)
  const deliveryMetric = delivery(data?.details)
  const pendingSupplier = countRisk('pendingSupplier', data?.suppliers,
    suppliers?.filter(row => row.admission_status === 'pending' && row.status === 1))
  return {
    kpis: [
      netAmountMetric(data?.details, details, procurementMonths(now, period)),
      toBeConvertedMetric(data?.requisitions, pr),
      deliveryMetric,
      pendingSupplier,
    ],
    metrics: [
      metric('monthlyAmount', [data?.details], details ? months(details, procurementMonths(now, period), true) : undefined, details, true),
      metric('orderStatus', [data?.orders], po ? groups(po, 'status') : undefined, po),
      metric('monthlyCount', [data?.orders], po ? months(po, procurementMonths(now, period), false) : undefined, po),
      metric('approval', [data?.requisitions], pr ? groups(pr, 'status') : undefined, pr),
      conversion(data),
      metric('supplierTop', [data?.details], details ? supplierRanking(details) : undefined, details, true),
      deliveryMetric,
      metric('materialTop', [data?.details], details ? materials(details) : undefined, details, true),
      metric('urgency', [data?.requisitions], pr ? groups(pr, 'urgency') : undefined, pr),
    ],
    risks: [
      countRisk('approvalAging', data?.requisitions, pending?.some(row => date(row, 'created_at') === '— — —') ? undefined : overdueApproval),
      countRisk('draftAging', data?.requisitions, pr?.some(row => row.status === 'draft' && date(row, 'created_at') === '— — —') ? undefined : oldDrafts),
      countRisk('dueSoon', data?.details, due), countRisk('overdueRisk', data?.orders, po?.some(row => typeof row.is_overdue !== 'boolean') ? undefined : overdue),
      pendingSupplier,
      { id: 'expiring', state: 'unsupported', rows: [], points: undefined },
      countRisk('unawarded', data?.comparisons, cp?.filter(row => ['draft', 'completed'].includes(text(row, 'status')) && !id(row.selected_supplier_id))),
    ],
  }
}
