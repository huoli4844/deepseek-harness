/** 质量展示值格式化与明细列投影；不发起请求、不创建新的业务枚举或改变原值。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveRow, ArchiveSort } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MetricId, QualityDetail, QualityDictionaries, QualityDictionaryCode, QualityState } from './model.ts'
import { qualityDate, qualityText } from './selectors.ts'

/** 后台字典不可用时的质量字段中文兜底；按字段隔离，避免同值不同义互相覆盖。 */
const QUALITY_DICTIONARY_FALLBACKS: Readonly<Partial<Record<QualityDictionaryCode, Readonly<Record<string, string>>>>> = {
  ss_inspection_type: {
    incoming: '来料检验', process: '过程检验', final: '成品检验', outgoing: '出厂检验',
    first_article: '首件检验', military: '军检', calibration: '校准',
  },
  shaoshi_status_131: { pending: '待检验', inspecting: '检验中', completed: '已完成' },
  shaoshi_status_76: { draft: '草稿', active: '有效', released: '已发布', obsolete: '已废止' },
  ss_incoming_inspection_conclusion: { pending: '待判定', qualified: '合格', unqualified: '不合格', concession: '让步接收' },
  ss_nonconformance_status: { open: '待处置', disposition_pending: '待决策', processing: '处置中', completed: '已完成' },
  ss_quality_severity: { minor: '轻微', general: '一般', major: '重大', critical: '严重' },
  qwh_ncm_disposition_method: {
    accept_as_is: '让步接收', rework: '返工', repair: '返修', scrap: '报废', return: '退回',
    return_to_supplier: '退供应商', replace: '换货', concession: '让步放行',
  },
  ss_ncm_defect_type: { appearance: '外观', dimension: '尺寸', function: '功能', process: '工艺' },
  ss_quality_exception_status: { open: '待处理', analyzing: '分析中', escalated: '已升级', closed: '已关闭' },
  ss_quality_exception_category: {
    manufacturing: '制造过程异常', incoming: '来料', material: '物料', process: '性能测试', customer: '客户反馈',
  },
  shaoshi_inspection_status: {
    pending: '待检', inspecting: '检验中', qualified: '合格', unqualified: '不合格', received: '已入库',
    passed: '检验合格', failed: '检验不合格', rejected: '已退回',
  },
}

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

/**
 * 按字段读取后台正式字典并转为中文标签，字典缺失时回退字段级中文兜底。
 * @param raw - 后台原始枚举值。
 * @param code - 字段对应的后台字典编码。
 * @param t - 质量文案翻译函数。
 * @param dictionaries - 质量快照中已加载的字段字典。
 * @returns 中文标签；仍无法识别时回退通用标签映射与原始值。
 */
export function qualityFieldLabel(raw: string, code: QualityDictionaryCode, t: WorkbenchT,
  dictionaries?: QualityDictionaries): string {
  if (!raw) return t('quality.unspecified')
  const key = raw.toLowerCase()
  const dictionary = dictionaries?.[code]
  const label = dictionary?.[raw] ?? dictionary?.[key]
  if (label !== undefined) return label
  const fallback = QUALITY_DICTIONARY_FALLBACKS[code]?.[raw] ?? QUALITY_DICTIONARY_FALLBACKS[code]?.[key]
  return fallback ?? qualityLabel(raw, t)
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
export function qualityDetailRows(records: readonly QualityDetail[], t: WorkbenchT, sort: ArchiveSort,
  dictionaries?: QualityDictionaries): readonly ArchiveRow[] {
  const statusCode = (resource: QualityDetail['resource']): QualityDictionaryCode | undefined => {
    if (resource === 'inspections') return 'shaoshi_status_131'
    if (resource === 'inspection-plans') return 'shaoshi_status_76'
    if (resource === 'ncm-orders') return 'ss_nonconformance_status'
    if (resource === 'quality-exceptions') return 'ss_quality_exception_status'
    return undefined
  }
  const unique = new Map(records.map(item => [`${item.resource}:${qualityText(item.record.id)}`, item]))
  const rows = [...unique].map(([key, { record: row, resource }]) => {
    const status = qualityText(row.status)
    const code = statusCode(resource)
    const statusLabel = code === undefined ? qualityLabel(status, t) : qualityFieldLabel(status, code, t, dictionaries)
    const categoryRaw = qualityText(row.category ?? row.severity)
    const categoryCode: QualityDictionaryCode = qualityText(row.category).trim() === '' ? 'ss_quality_severity' : 'ss_quality_exception_category'
    return { key, cells: {
      resource: t(`quality.resource.${resource}`), code: qualityText(row.code ?? row.id),
      name: qualityText(row.title ?? row.description ?? row.material_name ?? row.defect_description ?? row.remark),
      status: statusLabel,
      conclusion: qualityFieldLabel(qualityText(row.conclusion), 'ss_incoming_inspection_conclusion', t, dictionaries),
      inspectedQty: qualityText(row.inspected_qty), defectiveQty: qualityText(row.defective_qty),
      disposition: qualityFieldLabel(qualityText(row.disposition), 'qwh_ncm_disposition_method', t, dictionaries),
      quantity: qualityText(row.disposition_qty),
      category: qualityFieldLabel(categoryRaw, categoryCode, t, dictionaries),
      created: qualityDateTime(row.created_at), deadline: qualityDateTime(row.deadline),
      project: qualityText(row.project_id), arrival: qualityText(row.arrival_id), inspection: qualityText(row.inspection_id),
    } }
  })
  const get = (row: ArchiveRow) => qualityText(row.cells[sort.key])
  return rows.sort((a, b) => get(a).localeCompare(get(b), 'zh-CN', { numeric: true }) * (sort.direction === 'asc' ? 1 : -1))
}
