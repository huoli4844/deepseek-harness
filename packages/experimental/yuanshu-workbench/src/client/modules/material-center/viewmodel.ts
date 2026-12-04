/** 物资看板纯统计：按单位分别计算、按完整集合计数，缺字段及数据范围不一致时不推断库存风险。 */
import type { MaterialBoard, MaterialDetail, MaterialMetric, MaterialMetricId, MaterialPeriod,
  MaterialRead, MaterialResource, MaterialSnapshot, MaterialState } from './model.ts'
import { materialDate, materialGroups, materialMonths, materialNumber, materialText, materialUnit, materialUnitTotals } from './selectors.ts'

function records(read: MaterialRead | undefined, resource: MaterialResource): readonly MaterialDetail[] {
  return read?.state === 'ready' ? read.rows.map(record => ({ resource, record })) : []
}
function state(read: MaterialRead | undefined): MaterialState { return read?.state ?? 'loading' }
function metric(id: MaterialMetricId, read: MaterialRead | undefined, resource: MaterialResource,
  kind: MaterialMetric['kind'] = 'count'): MaterialMetric {
  return { id, state: state(read), records: records(read, resource), points: [], kind }
}
function count(id: MaterialMetricId, read: MaterialRead | undefined, resource: MaterialResource): MaterialMetric {
  const base = metric(id, read, resource)
  return read?.state === 'ready' ? { ...base, value: base.records.length } : base
}
function distribution(id: MaterialMetricId, read: MaterialRead | undefined, resource: MaterialResource,
  key: string, kind: MaterialMetric['kind'] = 'bar'): MaterialMetric {
  const base = metric(id, read, resource, kind)
  return base.state === 'ready' ? { ...base, points: materialGroups(base.records, key) } : base
}
function distinct(id: MaterialMetricId, read: MaterialRead | undefined, key: string): MaterialMetric {
  const base = metric(id, read, 'inventory')
  if (base.state !== 'ready') return base
  if (base.records.some(item => !materialText(item.record[key]))) return { ...base, state: 'missing' }
  return { ...base, value: new Set(base.records.map(item => materialText(item.record[key]))).size }
}
function stocked(read: MaterialRead | undefined): MaterialMetric {
  const base = metric('stockMaterials', read, 'inventory')
  if (base.state !== 'ready') return base
  if (base.records.some(item => !materialText(item.record.material_id) || materialNumber(item.record.quantity) === undefined)) {
    return { ...base, state: 'missing' }
  }
  const positive = base.records.filter(item => (materialNumber(item.record.quantity) ?? 0) > 0)
  return { ...base, records: positive, value: new Set(positive.map(item => materialText(item.record.material_id))).size }
}
function units(id: MaterialMetricId, read: MaterialRead | undefined, resource: MaterialResource,
  materials: MaterialRead | undefined, key: string): MaterialMetric {
  const base = metric(id, read, resource, 'units')
  if (base.state !== 'ready') return base
  const map = new Map(materials?.state === 'ready' ? materials.rows.map(row => [materialText(row.id), row]) : [])
  const points = materialUnitTotals(base.records, key, map, resource === 'inventory')
  return points === undefined ? { ...base, state: 'missing' } : { ...base, points }
}
function arrivalsTrend(read: MaterialRead | undefined, now: Date, period: MaterialPeriod): MaterialMetric {
  const base = metric('arrivalTrend', read, 'arrivals', 'line')
  if (base.state !== 'ready') return base
  if (base.records.some(item => !materialDate(item.record.arrived_date))) return { ...base, state: 'missing' }
  const points = materialMonths(now, period).map((label) => {
    const matches = base.records.filter(item => materialDate(item.record.arrived_date)?.startsWith(label))
    return { label, value: matches.length, records: matches }
  })
  return { ...base, points, records: points.flatMap(point => point.records) }
}
function fieldsRisk(id: MaterialMetricId, read: MaterialRead | undefined, key: string): MaterialMetric {
  const base = metric(id, read, 'materials')
  if (base.state !== 'ready') return base
  // 完全未发布字段与记录明确留空不是同一情况。
  if (base.records.some(item => !Object.hasOwn(item.record, key))) return { ...base, state: 'missing' }
  const selected = base.records.filter(item => !materialText(item.record[key]))
  return { ...base, records: selected, value: selected.length }
}
function safetyMissing(read: MaterialRead | undefined): MaterialMetric {
  const base = metric('missingSafetyStock', read, 'materials')
  if (base.state !== 'ready') return base
  if (base.records.some(item => !Object.hasOwn(item.record, 'safety_stock'))) return { ...base, state: 'missing' }
  const selected = base.records.filter((item) => {
    const number = materialNumber(item.record.safety_stock)
    return number === undefined || number <= 0
  })
  return { ...base, records: selected, value: selected.length }
}
function negativeStock(read: MaterialRead | undefined): MaterialMetric {
  const base = metric('negativeStock', read, 'inventory')
  if (base.state !== 'ready') return base
  if (base.records.some(item => materialNumber(item.record.quantity) === undefined)) return { ...base, state: 'missing' }
  const selected = base.records.filter(item => (materialNumber(item.record.quantity) ?? 0) < 0)
  return { ...base, records: selected, value: selected.length }
}
function lowStock(inventory: MaterialRead | undefined, materials: MaterialRead | undefined): MaterialMetric {
  const base = metric('lowStock', inventory, 'inventory')
  if (base.state !== 'ready') return base
  if (materials?.state !== 'ready') return { ...base, state: state(materials) }
  const master = new Map(materials.rows.map(row => [materialText(row.id), row]))
  const groups = new Map<string, { total: number; rows: MaterialDetail[] }>()
  for (const item of base.records) {
    const id = materialText(item.record.material_id), archive = master.get(id), quantity = materialNumber(item.record.quantity)
    if (!id || !archive || quantity === undefined || materialNumber(archive.safety_stock) === undefined
      || !materialUnit(item.record, master) || !materialText(archive.unit)) return { ...base, state: 'missing' }
    const current = groups.get(id) ?? { total: 0, rows: [] }
    current.total += quantity; current.rows.push(item); groups.set(id, current)
    if (!Number.isFinite(current.total)) return { ...base, state: 'missing' }
  }
  const selected = [...groups].filter(([id, group]) => {
    const safety = materialNumber(master.get(id)?.safety_stock)
    return safety !== undefined && safety > 0 && group.total < safety
  })
  return { ...base, value: selected.length, records: selected.flatMap(([, group]) => group.rows) }
}
function overdueChecks(read: MaterialRead | undefined, now: Date): MaterialMetric {
  const base = metric('overdueChecks', read, 'stock-checks')
  if (base.state !== 'ready') return base
  const ended = ['completed', 'closed', 'cancelled'], active = ['draft', 'pending', 'in_progress', 'processing']
  if (base.records.some(item => ![...ended, ...active].includes(materialText(item.record.status).toLowerCase()))) {
    return { ...base, state: 'missing' }
  }
  const pending = base.records.filter(item => active.includes(materialText(item.record.status).toLowerCase()))
  if (pending.some(item => !Object.hasOwn(item.record, 'planned_date')
    || (item.record.planned_date && !materialDate(item.record.planned_date)))) {
    return { ...base, state: 'missing' }
  }
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now)
  const selected = pending.filter((item) => {
    const date = materialDate(item.record.planned_date)
    return date !== undefined && date < today
  })
  return { ...base, records: selected, value: selected.length }
}
/** 所有统计只基于已完整读取的授权集合；不将到货视为入库、不将采购申请视为领料。 */
export function materialBoard(data: MaterialSnapshot | undefined, now: Date, period: MaterialPeriod): MaterialBoard {
  const materials = data?.materials, inventory = data?.inventory, arrivals = data?.arrivals, checks = data?.['stock-checks']
  return {
    kpis: [count('archives', materials, 'materials'), stocked(inventory), count('stockEntries', inventory, 'inventory'),
      distinct('warehouses', inventory, 'warehouse'), count('arrivals', arrivals, 'arrivals'), count('stockChecks', checks, 'stock-checks')],
    charts: [arrivalsTrend(arrivals, now, period), units('arrivalUnits', arrivals, 'arrivals', materials, 'arrived_qty'),
      distribution('types', materials, 'materials', 'material_type', 'donut'),
      distribution('levels', materials, 'materials', 'critical_level', 'donut'),
      distribution('categories', materials, 'materials', 'category_code'),
      distribution('warehouseEntries', inventory, 'inventory', 'warehouse'),
      units('stockUnits', inventory, 'inventory', materials, 'quantity'),
      distribution('checkStates', checks, 'stock-checks', 'status', 'donut')],
    attention: [lowStock(inventory, materials), negativeStock(inventory), fieldsRisk('uncategorized', materials, 'category_code'),
      fieldsRisk('missingUnits', materials, 'unit'), safetyMissing(materials), overdueChecks(checks, now),
      ...(['inventoryValue', 'turnover', 'outbound'] as const).map(id => ({ id, state: 'unsupported',
        records: [], points: [], kind: 'count' } as const))],
  }
}
