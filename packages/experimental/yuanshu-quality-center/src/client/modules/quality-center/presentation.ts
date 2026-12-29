/** 质量展示值格式化与明细列投影；不发起请求、不创建新的业务枚举或改变原值。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveRow, ArchiveSort } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MetricId, QualityDetail, QualityState } from './model.ts'
import { qualityDate, qualityText } from './selectors.ts'

const QUALITY_STATE_LABELS: Readonly<Record<QualityState, string>> = {
  loading: '正在加载', ready: '已就绪', denied: '权限受限', failure: '读取失败，请稍后重试',
  missing: '状态信息待核实', unsupported: '暂未开放数据', empty: '暂无比例样本',
}
const QUALITY_METRIC_HINTS: Readonly<Partial<Record<MetricId, string>>> = {
  capa: 'CAPA 台账尚未开放，暂不统计到期或逾期数量。',
  concession: '批次质量状态尚未开放，暂不统计让步接收批次。',
  tasks: '检验任务尚未开放，暂不统计超期检验任务。',
  flow: '按到货与检验的关联关系核对记录数；并列环节不计算转化率。',
  openExceptions: '尚未结束的质量异常。',
}

/**
 * 返回质量指标状态的中文业务提示，不使用实现期术语。
 * @param state - 指标或来源状态。
 * @returns 用户可读的状态文案。
 */
export function qualityStateLabel(state: QualityState): string {
  return QUALITY_STATE_LABELS[state]
}

/**
 * 返回指标说明；缺少正式数据来源的指标使用业务口径说明。
 * @param id - 质量指标标识。
 * @param t - 质量文案翻译函数。
 * @returns 指标说明文案。
 */
export function qualityMetricHint(id: MetricId, t: WorkbenchT): string {
  return QUALITY_METRIC_HINTS[id] ?? t(`quality.hint.${id}`)
}

/** 只读翻译已知业务词，未知值原样保留；不得用来限制表单允许取值。 */
export function qualityLabel(raw: string, t: WorkbenchT): string {
  if (!raw) return t('quality.unspecified')
  const labels: Readonly<Record<string, Parameters<WorkbenchT>[0]>> = {
    qualified: 'quality.label.qualified', unqualified: 'quality.label.unqualified', passed: 'quality.label.passed', failed: 'quality.label.failed',
    completed: 'quality.label.completed', pending: 'quality.label.pending', draft: 'quality.label.draft',
    closed: 'quality.label.closed', resolved: 'quality.label.resolved', open: 'quality.label.open',
    processing: 'quality.label.processing', in_progress: 'quality.label.in_progress', inspecting: 'quality.label.inspecting', handling: 'quality.label.handling',
    rework: 'quality.label.rework', repair: 'quality.label.repair', concession: 'quality.label.concession', scrap: 'quality.label.scrap',
    return: 'quality.label.return', returned: 'quality.label.returned', manufacturing: 'quality.label.manufacturing', design: 'quality.label.design',
    supplier: 'quality.label.supplier', major: 'quality.label.major', minor: 'quality.label.minor', critical: 'quality.label.critical',
    arrivals: 'quality.label.arrivals', linkedInspections: 'quality.label.linkedInspections', linkedExceptions: 'quality.label.linkedExceptions',
    closedExceptions: 'quality.label.closedExceptions',
  }
  const key = labels[raw] ?? labels[raw.toLowerCase()]
  return key ? t(key) : raw
}
/** 数量最多四位小数，比例保留一位，不补业务单位。 */
export function qualityValue(value: number | undefined, percent = false): string {
  return value === undefined ? '— — —' : value.toLocaleString('zh-CN', { maximumFractionDigits: percent ? 1 : 4 })
}
/** 合法时间戳显式转换为北京时间，只有日期的字段不改变日历日期。 */
export function qualityDateTime(value: unknown): string {
  const date = qualityDate(value)
  if (!date) return '— — —'
  const text = qualityText(value)
  return text.length === 10 ? date : new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(text))
}
/** 混合来源下钻按表和主键去重，保留实际字段，排序在分页前执行。 */
export function qualityDetailRows(records: readonly QualityDetail[], t: WorkbenchT, sort: ArchiveSort): readonly ArchiveRow[] {
  const unique = new Map(records.map(item => [`${item.resource}:${qualityText(item.record.id)}`, item]))
  const rows = [...unique].map(([key, { record: row, resource }]) => ({ key, cells: {
    resource: t(`quality.resource.${resource}`), code: qualityText(row.code ?? row.id),
    name: qualityText(row.title ?? row.description ?? row.material_name ?? row.defect_description ?? row.remark),
    status: qualityLabel(qualityText(row.status), t), conclusion: qualityLabel(qualityText(row.conclusion), t),
    inspectedQty: qualityText(row.inspected_qty), defectiveQty: qualityText(row.defective_qty),
    disposition: qualityLabel(qualityText(row.disposition), t), quantity: qualityText(row.disposition_qty),
    category: qualityLabel(qualityText(row.category ?? row.severity), t),
    created: qualityDateTime(row.created_at), deadline: qualityDateTime(row.deadline),
    project: qualityText(row.project_id), arrival: qualityText(row.arrival_id), inspection: qualityText(row.inspection_id),
  } }))
  const get = (row: ArchiveRow) => qualityText(row.cells[sort.key])
  return rows.sort((a, b) => get(a).localeCompare(get(b), 'zh-CN', { numeric: true }) * (sort.direction === 'asc' ? 1 : -1))
}
