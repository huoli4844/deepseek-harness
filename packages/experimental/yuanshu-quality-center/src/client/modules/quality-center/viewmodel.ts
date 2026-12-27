/** 质量中心统计口径：区分记录数与数量、全局与期间、缺失与零；不依赖 React、请求或翻译。 */
import type { MetricId, QualityBoard, QualityDetail, QualityMetric, QualityPeriod, QualityRead,
  QualitySnapshot, QualityState } from './model.ts'
import { qualityDate, qualityDispositions, qualityGroups, qualityMonths, qualitySum, qualityText } from './selectors.ts'

function metric(id: MetricId, state: QualityState, records: readonly QualityDetail[] = [],
  unit: QualityMetric['unit'] = 'records', value?: number): QualityMetric {
  return { id, state, records, unit, points: [], ...(value === undefined ? {} : { value }) }
}
function details(read: QualityRead | undefined, resource: QualityDetail['resource']): readonly QualityDetail[] {
  return read?.state === 'ready' ? read.rows.map(record => ({ resource, record })) : []
}
function state(read: QualityRead | undefined): QualityState { return read?.state ?? 'loading' }
function count(id: MetricId, read: QualityRead | undefined, resource: QualityDetail['resource']) {
  const records = details(read, resource)
  return metric(id, state(read), records, 'records', read?.state === 'ready' ? records.length : undefined)
}
function quantity(id: MetricId, records: readonly QualityDetail[], readState: QualityState, key: string) {
  const value = readState === 'ready' ? qualitySum(records, key) : undefined
  return metric(id, readState === 'ready' && value === undefined ? 'missing' : readState, records, 'quantity', value)
}
function trend(id: MetricId, records: readonly QualityDetail[], readState: QualityState, key: string,
  now: Date, period: QualityPeriod): QualityMetric {
  const base = metric(id, readState, records, 'quantity')
  if (readState !== 'ready') return base
  const excluded = records.filter(item => !qualityDate(item.record.created_at)).length
  if (excluded) return { ...base, state: 'missing', excluded }
  const points = qualityMonths(now, period).map((label) => {
    const rows = records.filter(item => qualityDate(item.record.created_at)?.startsWith(label))
    return { label, value: qualitySum(rows, key), records: rows }
  })
  if (points.some(point => point.value === undefined)) return { ...base, state: 'missing' }
  return { ...base, points: points.flatMap(point => typeof point.value === 'number' ? [{ ...point, value: point.value }] : []),
    records: points.flatMap(point => point.records) }
}
function distribution(id: MetricId, records: readonly QualityDetail[], readState: QualityState, key: string): QualityMetric {
  return { ...metric(id, readState, records), points: readState === 'ready' ? qualityGroups(records, key) : [] }
}
/** 状态仅用于只读统计，遇到未识别状态不推断其是否已结束。 */
function lifecycle(row: QualityDetail): 'done' | 'active' | undefined {
  const value = qualityText(row.record.status).toLowerCase()
  if (['closed', 'completed', 'resolved'].includes(value)) return 'done'
  if (['draft', 'pending', 'open', 'processing', 'in_progress', 'inspecting', 'handling'].includes(value)) return 'active'
  return undefined
}
function completion(records: readonly QualityDetail[], readState: QualityState): QualityMetric {
  const base = metric('completion', readState, records, 'percent')
  if (readState !== 'ready') return base
  if (!records.length) return { ...base, state: 'empty' }
  if (records.some(row => lifecycle(row) === undefined)) return { ...base, state: 'missing' }
  const done = records.filter(row => lifecycle(row) === 'done')
  return { ...base, value: done.length / records.length * 100,
    points: [{ label: 'completed', value: done.length, records: done },
      { label: 'pending', value: records.length - done.length, records: records.filter(row => lifecycle(row) !== 'done') }] }
}
function attention(id: MetricId, read: QualityRead | undefined, resource: QualityDetail['resource'],
  now: Date, mode: 'open' | 'due' | 'overdue'): QualityMetric {
  const records = details(read, resource), base = metric(id, state(read), records)
  if (base.state !== 'ready') return base
  if (records.some(row => lifecycle(row) === undefined)) return { ...base, state: 'missing' }
  const active = records.filter(row => lifecycle(row) === 'active')
  if (mode !== 'open' && active.some(row => !Object.hasOwn(row.record, 'deadline') || (row.record.deadline && !qualityDate(row.record.deadline)))) {
    return { ...base, state: 'missing' }
  }
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now)
  const end = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1,
    Number(today.slice(8)) + 7)).toISOString().slice(0, 10)
  const rows = active.filter((row) => {
    if (mode === 'open') return true
    const date = qualityDate(row.record.deadline)
    return date !== undefined && (mode === 'overdue' ? date < today : date >= today && date <= end)
  })
  return { ...base, records: rows, value: rows.length }
}
function flow(snapshot: QualitySnapshot | undefined): QualityMetric {
  const inputs = [snapshot?.arrivals, snapshot?.inspections, snapshot?.['quality-exceptions']]
  const bad = inputs.find(read => read?.state !== 'ready')
  if (inputs.some(read => read?.state !== 'ready')) return metric('flow', state(bad))
  const arrivals = details(snapshot?.arrivals, 'arrivals'), inspections = details(snapshot?.inspections, 'inspections')
  const exceptions = details(snapshot?.['quality-exceptions'], 'quality-exceptions')
  const arrivalIds = new Set(arrivals.map(item => qualityText(item.record.id)))
  if (inspections.some(item => !qualityText(item.record.arrival_id))) return metric('flow', 'missing')
  const linked = inspections.filter(item => arrivalIds.has(qualityText(item.record.arrival_id)))
  const ids = new Set(linked.map(item => qualityText(item.record.id)))
  const related = exceptions.filter(item => ids.has(qualityText(item.record.inspection_id)))
  if (related.some(item => lifecycle(item) === undefined)) return metric('flow', 'missing')
  return { ...metric('flow', 'ready', [...arrivals, ...linked, ...related]), points: [
    { label: 'arrivals', value: arrivals.length, records: arrivals },
    { label: 'linkedInspections', value: linked.length, records: linked },
    { label: 'linkedExceptions', value: related.length, records: related },
    { label: 'closedExceptions', value: related.filter(row => lifecycle(row) === 'done').length,
      records: related.filter(row => lifecycle(row) === 'done') },
  ] }
}
/** C 类关注项没有正式接口，只给出待接入状态，不填零也不发布数量。 */
function unsupported(id: MetricId): QualityMetric {
  return metric(id, 'unsupported')
}
/** 从完整集合生成面板；CAPA 与让步接收批次作为 C 类关注项占位，不填零。 */
export function qualityBoard(snapshot: QualitySnapshot | undefined, now: Date, period: QualityPeriod): QualityBoard {
  const inspections = snapshot?.inspections, ncm = snapshot?.['ncm-orders'], exceptions = snapshot?.['quality-exceptions']
  const rows = details(inspections, 'inspections'), ncms = details(ncm, 'ncm-orders'), issues = details(exceptions, 'quality-exceptions')
  const dispositions = ncm?.state === 'ready' ? qualityDispositions(ncms) : undefined
  return {
    kpis: [count('records', inspections, 'inspections'), quantity('inspected', rows, state(inspections), 'inspected_qty'),
      quantity('defective', rows, state(inspections), 'defective_qty'), count('exceptions', exceptions, 'quality-exceptions')],
    charts: [trend('inspectedTrend', rows, state(inspections), 'inspected_qty', now, period),
      trend('defectiveTrend', rows, state(inspections), 'defective_qty', now, period),
      distribution('conclusions', rows, state(inspections), 'conclusion'),
      { ...metric('dispositions', ncm?.state === 'ready' && !dispositions ? 'missing' : state(ncm), ncms, 'quantity'), points: dispositions ?? [] },
      flow(snapshot), completion(rows, state(inspections)), distribution('categories', issues, state(exceptions), 'category'),
      distribution('severity', ncms, state(ncm), 'severity')],
    risks: [attention('openExceptions', exceptions, 'quality-exceptions', now, 'open'),
      attention('dueExceptions', exceptions, 'quality-exceptions', now, 'due'),
      attention('overdueExceptions', exceptions, 'quality-exceptions', now, 'overdue'),
      attention('overdueNcm', ncm, 'ncm-orders', now, 'overdue'),
      unsupported('capa'), unsupported('concession')],
  }
}
