/** 物资展示投影：翻译正式业务词、解析分类名称、格式化北京日期并构建明细，不读取网络或修改原值。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveRow, ArchiveSort } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ChartSpec } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { typeLabel, levelLabel } from './material-labels.ts'
import type { MaterialMetric, MaterialMetricId, MaterialSnapshot, MaterialDetail, MaterialState } from './model.ts'
import { materialDate, materialNumber, materialText, materialUnit } from './selectors.ts'

/** 明细与图表统一使用真实分类目录；取不到名称时保留编码。 */
function categoryNames(data: MaterialSnapshot | undefined): ReadonlyMap<string, string> {
  const categories = data?.['material-categories']
  return new Map(categories?.state === 'ready' ? categories.rows.map(row => [materialText(row.code), materialText(row.name)]) : [])
}
/** 只读展示已知状态词，未知状态原样显示，不创建新的表单取值。 */
export function materialStatus(value: unknown, t: WorkbenchT): string {
  const text = materialText(value)
  const keys: Readonly<Record<string, Parameters<WorkbenchT>[0]>> = {
    draft: 'materialCenter.label.draft', pending: 'materialCenter.label.pending', completed: 'materialCenter.label.completed',
    closed: 'materialCenter.label.closed', cancelled: 'materialCenter.label.cancelled', in_progress: 'materialCenter.label.in_progress',
    processing: 'materialCenter.label.processing', active: 'materialCenter.label.active',
  }
  if (!text) return t('materialCenter.unspecified')
  const key = keys[text.toLowerCase()]
  return key ? t(key) : text
}
/** 数值独立格式化，缺失值保留未知提示。 */
export function materialValue(value: number | undefined): string {
  return value === undefined ? '— — —' : value.toLocaleString('zh-CN', { maximumFractionDigits: 4 })
}

const STATE_LABELS: Readonly<Record<MaterialState, string>> = {
  loading: '正在读取',
  ready: '已就绪',
  failure: '读取失败，请稍后重试',
  denied: '权限受限',
  missing: '数据字段不完整，暂不统计',
  unsupported: '暂未提供',
}

/**
 * 将统计状态转为面向业务用户的说明，不展示内部口径用语。
 * @param state - 视图模型确定的指标状态。
 * @returns 中文业务状态文案。
 */
export function materialStateLabel(state: MaterialState): string {
  return STATE_LABELS[state]
}

const BUSINESS_HINTS: Partial<Record<MaterialMetricId, string>> = {
  inventoryValue: '库存金额与计价口径尚未统一，暂不展示库存估值；物料建议价不作为库存成本。',
  turnover: '缺少完整出入库记录，暂不计算库存周转与库龄。',
  outbound: '出库与领用数据暂未提供，当前无法统计。',
}

/**
 * 读取指标说明；统计口径未提供的指标使用业务化说明替代内部用语。
 * @param metricId - 指标标识。
 * @param t - 物资文案翻译函数。
 * @returns 指标说明文本。
 */
export function materialHint(metricId: MaterialMetricId, t: WorkbenchT): string {
  return BUSINESS_HINTS[metricId] ?? t(`materialCenter.hint.${metricId}`)
}
/** 显示数量与对应单位，不根据单位名称生成任何换算。 */
export function materialPointLabel(metric: MaterialMetric, label: string, data: MaterialSnapshot | undefined, t: WorkbenchT): string {
  if (!label) return t('materialCenter.unspecified')
  if (metric.id === 'types') return typeLabel(label, t)
  if (metric.id === 'levels') return levelLabel(label, t)
  if (metric.id === 'categories') return categoryNames(data).get(label) || label
  if (metric.id === 'checkStates') return materialStatus(label, t)
  return label
}
/** 只将有同一计数口径的序列绘成图表，不把不同计量单位作大小比较。 */
export function materialChart(metric: MaterialMetric, data: MaterialSnapshot | undefined, t: WorkbenchT): ChartSpec | undefined {
  if (metric.state !== 'ready' || !metric.points.length || metric.kind === 'units' || metric.kind === 'count') return undefined
  const title = t(`materialCenter.${metric.id}`)
  if (metric.kind === 'donut') return metric.points.some(point => point.value > 0)
    ? { kind: 'donut', title, items: metric.points.map(point => ({ name: materialPointLabel(metric, point.label, data, t), value: point.value })) }
    : undefined
  const axis = { labels: metric.points.map(point => materialPointLabel(metric, point.label, data, t)),
    series: [{ name: title, values: metric.points.map(point => point.value) }] }
  return metric.kind === 'line' ? { kind: 'line', title, data: axis } : { kind: 'bar', title, data: axis, stacked: false }
}
function dateTime(value: unknown): string {
  const date = materialDate(value)
  if (!date) return '— — —'
  const text = materialText(value)
  return text.length === 10 ? date : new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric',
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(text))
}
/** 下钻按来源及主键去重，跨仓库台账保留，并在分页前排序。 */
export function materialDetailRows(records: readonly MaterialDetail[], data: MaterialSnapshot | undefined,
  t: WorkbenchT, sort: ArchiveSort): readonly ArchiveRow[] {
  const archives = data?.materials
  const master = new Map(archives?.state === 'ready' ? archives.rows.map(row => [materialText(row.id), row]) : [])
  const categories = categoryNames(data)
  const unique = new Map(records.map(item => [`${item.resource}:${materialText(item.record.id)}`, item]))
  const rows: ArchiveRow[] = [...unique].map(([key, { resource, record: row }]) => {
    const archive = resource === 'materials' ? row : master.get(materialText(row.material_id))
    const category = materialText(row.category_code ?? archive?.category_code)
    return { key, cells: {
      resource: t(`materialCenter.resource.${resource}`), code: materialText(row.code ?? row.id),
      name: materialText(row.material_name ?? archive?.name ?? row.name ?? row.remark),
      materialId: materialText(resource === 'materials' ? row.id : row.material_id),
      warehouse: materialText(row.warehouse), location: materialText(row.location),
      status: resource === 'materials' && ['0', '1'].includes(materialText(row.status))
        ? t(materialText(row.status) === '1' ? 'materialCenter.label.enabled' : 'materialCenter.label.disabled') : materialStatus(row.status, t),
      type: typeLabel(materialText(row.material_type ?? archive?.material_type), t),
      level: levelLabel(materialText(row.critical_level ?? archive?.critical_level), t),
      category: categories.get(category) || category, unit: materialUnit(row, master) ?? materialText(archive?.unit),
      quantity: materialNumber(row.quantity), arrivedQty: materialNumber(row.arrived_qty),
      safetyStock: materialNumber(row.safety_stock ?? archive?.safety_stock),
      date: dateTime(row.arrived_date ?? row.planned_date), created: dateTime(row.created_at), batch: materialText(row.batch_no),
    } }
  })
  const value = (row: ArchiveRow) => row.cells[sort.key]
  return rows.sort((a, b) => {
    const left = value(a), right = value(b)
    if (typeof left === 'number' && typeof right === 'number') return (left - right) * (sort.direction === 'asc' ? 1 : -1)
    return materialText(left).localeCompare(materialText(right), 'zh-CN', { numeric: true }) * (sort.direction === 'asc' ? 1 : -1)
  })
}
