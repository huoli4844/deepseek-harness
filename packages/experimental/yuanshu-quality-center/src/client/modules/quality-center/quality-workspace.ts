/** 质量业务台账投影：把已授权记录整理成列表卡片与详情字段，不持有 React 或网络状态。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualityDictionaries, QualityDictionaryCode, QualityRead, QualityRecord, QualitySnapshot } from './model.ts'
import { qualityNumber, qualityText } from './selectors.ts'
import { qualityDateTime, qualityFieldLabel, qualityLabel, qualityValue } from './presentation.ts'

/** 对象详情中的单个中文标签字段。 */
export interface QualityField {
  readonly label: string
  readonly value: string
}

/** 列表卡片与详情的只读投影；保留原始记录用于判断可执行的质量写操作。 */
export interface QualityListItem {
  readonly id: string
  readonly title: string
  readonly status: string
  readonly statusValue: string
  readonly statusTone: 'accent' | 'warn' | 'ok' | 'neutral'
  readonly summary: string
  readonly meta: string
  readonly side?: string
  readonly fields: readonly QualityField[]
  readonly searchText: string
  readonly promptContext: string
  readonly record: QualityRecord
}

/** 四个质量页签所需的列表数据，全部来自同一份授权快照。 */
export interface QualityWorkspace {
  readonly inspections: readonly QualityListItem[]
  readonly plans: readonly QualityListItem[]
  readonly ncm: readonly QualityListItem[]
  readonly exceptions: readonly QualityListItem[]
  readonly arrivals: readonly QualityListItem[]
}

const ARRIVAL_LABELS: Readonly<Record<string, string>> = {
  id: '到货标识', code: '到货单号', arrival_no: '到货单号', status: '状态', inspection_status: '检验状态', batch_no: '批次号',
  supplier_id: '供应商', supplier_name: '供应商', project_id: '项目', project_name: '项目',
  material_id: '物料', material_name: '物料', po_id: '采购单', arrival_date: '到货日期',
  received_at: '接收时间', created_at: '创建时间', updated_at: '更新时间', remark: '备注',
}

function rows(read: QualityRead | undefined): readonly BusinessRecord[] {
  return read?.state === 'ready' ? read.rows : []
}

function numeric(value: unknown): string {
  const number = qualityNumber(value)
  return number === undefined ? '— — —' : qualityValue(number)
}

function textOrDash(value: unknown): string {
  const text = qualityText(value).trim()
  return text === '' ? '— — —' : text
}

function dictionaryOrDash(value: unknown, code: QualityDictionaryCode, t: WorkbenchT,
  dictionaries?: QualityDictionaries): string {
  const text = qualityText(value).trim()
  return text === '' ? '— — —' : qualityFieldLabel(text, code, t, dictionaries)
}

function personOrUnassigned(value: unknown): string {
  const result = qualityText(value).trim()
  return result === '' || result === '0' ? '未分配' : `账号 #${result}`
}

function dateOrDash(value: unknown): string {
  const text = qualityText(value)
  return text === '' ? '— — —' : qualityDateTime(text)
}

function sameId(left: unknown, right: unknown): boolean {
  const a = qualityText(left).trim(), b = qualityText(right).trim()
  return a !== '' && a === b
}

function toneOf(raw: string): QualityListItem['statusTone'] {
  const value = raw.toLowerCase()
  if (['closed', 'completed', 'resolved', 'passed', 'qualified', 'active', 'released', 'approved'].includes(value)) return 'ok'
  if (['failed', 'unqualified', 'rejected', 'overdue', 'open', 'pending', 'draft', 'processing', 'in_progress',
    'inspecting', 'handling'].includes(value)) return 'warn'
  return raw === '' ? 'neutral' : 'accent'
}

function statusOf(raw: string, t: WorkbenchT, code?: QualityDictionaryCode,
  dictionaries?: QualityDictionaries): string {
  return raw === '' ? '未填写' : code === undefined ? qualityLabel(raw, t) : qualityFieldLabel(raw, code, t, dictionaries)
}

function buildItem(input: {
  readonly id: string
  readonly title: string
  readonly statusRaw: string
  readonly status: string
  readonly summary: string
  readonly meta: string
  readonly side?: string
  readonly fields: readonly QualityField[]
  readonly record: QualityRecord
  readonly t: WorkbenchT
}): QualityListItem {
  const fields = input.fields.filter(field => field.value !== '')
  const searchText = [input.title, input.summary, input.meta, ...fields.map(field => `${field.label}:${field.value}`)]
    .join(' ').toLowerCase()
  const promptContext = `对象类型：${input.title}\n${fields.map(field => `${field.label}=${field.value}`).join('；')}`
  return {
    id: input.id,
    title: input.title,
    status: input.status,
    statusValue: input.statusRaw,
    statusTone: toneOf(input.statusRaw),
    summary: input.summary,
    meta: input.meta,
    ...(input.side === undefined ? {} : { side: input.side }),
    fields,
    searchText,
    promptContext,
    record: input.record,
  }
}

function inspectionItems(snapshot: QualitySnapshot | undefined, t: WorkbenchT): readonly QualityListItem[] {
  const exceptions = rows(snapshot?.['quality-exceptions']), ncm = rows(snapshot?.['ncm-orders'])
  const dictionaries = snapshot?.dictionaries
  return rows(snapshot?.inspections).map((row) => {
    const id = qualityText(row.id)
    const code = qualityText(row.code) || `检验记录 #${id}`
    const statusRaw = qualityText(row.status), conclusionRaw = qualityText(row.conclusion)
    const linkedExceptions = exceptions.filter(item => sameId(item.inspection_id, id))
    const linkedNcm = ncm.filter(item => sameId(item.inspection_id, id))
    const inspected = numeric(row.inspected_qty), defective = numeric(row.defective_qty)
    const conclusion = conclusionRaw
      ? qualityFieldLabel(conclusionRaw, 'ss_incoming_inspection_conclusion', t, dictionaries) : '未填写'
    const inspectionType = dictionaryOrDash(row.inspection_type, 'ss_inspection_type', t, dictionaries)
    const status = statusOf(statusRaw, t, 'shaoshi_status_131', dictionaries)
    return buildItem({
      id, title: code, statusRaw, status, t,
      summary: `结论：${conclusion} · 检验数量：${inspected} · 不合格数量：${defective}`,
      meta: `检验类型：${inspectionType} · 到货：${textOrDash(row.arrival_id)} · 创建：${dateOrDash(row.created_at)}`,
      fields: [
        { label: '检验单号', value: code }, { label: '状态', value: status },
        { label: '检验结论', value: conclusion }, { label: '检验数量', value: inspected },
        { label: '不合格数量', value: defective }, { label: '合格数量', value: numeric(row.qualified_qty) },
        { label: '检验类型', value: inspectionType }, { label: '检验人', value: personOrUnassigned(row.inspector_user_id) },
        { label: '到货记录', value: textOrDash(row.arrival_id) },
        { label: '检验计划', value: textOrDash(row.inspection_plan_id) }, { label: '物料', value: textOrDash(row.material_id) },
        { label: '项目', value: textOrDash(row.project_id) }, { label: '检验时间', value: dateOrDash(row.inspected_at) },
        { label: '创建时间', value: dateOrDash(row.created_at) }, { label: '质量评审', value: textOrDash(row.quality_review) },
        { label: '备注', value: textOrDash(row.remark) },
        { label: '关联质量异常', value: linkedExceptions.length === 0 ? '无' : `${linkedExceptions.length} 条` },
        { label: '关联不合格品单', value: linkedNcm.length === 0 ? '无' : `${linkedNcm.length} 条` },
      ],
      record: row,
    })
  })
}

function planItems(snapshot: QualitySnapshot | undefined, t: WorkbenchT): readonly QualityListItem[] {
  const dictionaries = snapshot?.dictionaries
  return rows(snapshot?.['inspection-plans']).map((row) => {
    const id = qualityText(row.id)
    const code = qualityText(row.code) || `检验计划 #${id}`
    const planName = qualityText(row.plan_name) || code
    const statusRaw = qualityText(row.status), status = statusOf(statusRaw, t, 'shaoshi_status_76', dictionaries)
    const inspectionType = dictionaryOrDash(row.inspection_type, 'ss_inspection_type', t, dictionaries)
    return buildItem({
      id, title: planName, statusRaw, status, t,
      summary: `编码：${code} · 检验类型：${inspectionType} · 采样方式：${textOrDash(row.sampling_method)}`,
      meta: `版本：${textOrDash(row.version)} · AQL：${textOrDash(row.aql_value)} · 创建：${dateOrDash(row.created_at)}`,
      fields: [
        { label: '计划编码', value: code }, { label: '计划名称', value: planName },
        { label: '状态', value: status }, { label: '检验类型', value: inspectionType },
        { label: '采样方式', value: textOrDash(row.sampling_method) }, { label: '接收质量限 AQL', value: textOrDash(row.aql_value) },
        { label: '版本', value: textOrDash(row.version) }, { label: '物料', value: textOrDash(row.material_id) },
        { label: '负责人', value: personOrUnassigned(row.owner_user_id) }, { label: '工程文档', value: textOrDash(row.engineering_doc_id) },
        { label: '创建时间', value: dateOrDash(row.created_at) }, { label: '更新时间', value: dateOrDash(row.updated_at) },
      ],
      record: row,
    })
  })
}

function ncmItems(snapshot: QualitySnapshot | undefined, t: WorkbenchT): readonly QualityListItem[] {
  const dictionaries = snapshot?.dictionaries
  return rows(snapshot?.['ncm-orders']).map((row) => {
    const id = qualityText(row.id)
    const code = qualityText(row.code) || `不合格品单 #${id}`
    const statusRaw = qualityText(row.status), status = statusOf(statusRaw, t, 'ss_nonconformance_status', dictionaries)
    const severity = qualityText(row.severity), disposition = qualityText(row.disposition)
    const severityLabel = severity ? qualityFieldLabel(severity, 'ss_quality_severity', t, dictionaries) : '未填写'
    const dispositionLabel = disposition ? qualityFieldLabel(disposition, 'qwh_ncm_disposition_method', t, dictionaries) : '未填写'
    const defectType = dictionaryOrDash(row.defect_type, 'ss_ncm_defect_type', t, dictionaries)
    const description = qualityText(row.defect_description) || '未填写缺陷说明'
    return buildItem({
      id, title: code, statusRaw, status, t,
      summary: description,
      meta: `严重度：${severityLabel} · 不合格数量：${numeric(row.defective_qty)} · 截止：${dateOrDash(row.deadline)}`,
      fields: [
        { label: '不合格品单号', value: code }, { label: '状态', value: status },
        { label: '严重程度', value: severityLabel },
        { label: '缺陷类型', value: defectType }, { label: '缺陷说明', value: description },
        { label: '不合格数量', value: numeric(row.defective_qty) }, { label: '总数量', value: numeric(row.total_qty) },
        { label: '处置方式', value: dispositionLabel },
        { label: '处置数量', value: numeric(row.disposition_qty) },
        { label: '返工成本', value: numeric(row.rework_cost) }, { label: '报废成本', value: numeric(row.scrap_cost) },
        { label: '卖方扣款', value: numeric(row.seller_chargeback) }, { label: '截止时间', value: dateOrDash(row.deadline) },
        { label: '完成时间', value: dateOrDash(row.completed_at) }, { label: '处理人', value: personOrUnassigned(row.handler_user_id) },
        { label: '供应商', value: textOrDash(row.supplier_id) }, { label: '采购单', value: textOrDash(row.po_id) },
        { label: '物料', value: textOrDash(row.material_id) }, { label: '项目', value: textOrDash(row.project_id) },
        { label: '关联检验', value: textOrDash(row.inspection_id) }, { label: '关联质量异常', value: textOrDash(row.exception_id) },
        { label: '备注', value: textOrDash(row.remark) },
      ],
      record: row,
    })
  })
}

function exceptionItems(snapshot: QualitySnapshot | undefined, t: WorkbenchT): readonly QualityListItem[] {
  const dictionaries = snapshot?.dictionaries
  return rows(snapshot?.['quality-exceptions']).map((row) => {
    const id = qualityText(row.id)
    const code = qualityText(row.code) || `质量异常 #${id}`
    const title = qualityText(row.title) || code
    const statusRaw = qualityText(row.status), status = statusOf(statusRaw, t, 'ss_quality_exception_status', dictionaries)
    const category = qualityText(row.category), severity = qualityText(row.severity)
    const categoryLabel = category ? qualityFieldLabel(category, 'ss_quality_exception_category', t, dictionaries) : '未填写'
    const severityLabel = severity ? qualityFieldLabel(severity, 'ss_quality_severity', t, dictionaries) : '未填写'
    return buildItem({
      id, title, statusRaw, status, t,
      summary: qualityText(row.description) || '未填写异常说明',
      meta: `分类：${categoryLabel} · 严重度：${severityLabel} · 截止：${dateOrDash(row.deadline)}`,
      fields: [
        { label: '异常单号', value: code }, { label: '标题', value: title },
        { label: '状态', value: status }, { label: '分类', value: categoryLabel },
        { label: '严重程度', value: severityLabel },
        { label: '异常说明', value: textOrDash(row.description) }, { label: '根因', value: textOrDash(row.root_cause) },
        { label: '纠正措施', value: textOrDash(row.correction_action) }, { label: '预防措施', value: textOrDash(row.preventive_action) },
        { label: '负责人', value: personOrUnassigned(row.handler_user_id) }, { label: '升级对象', value: personOrUnassigned(row.escalated_to) },
        { label: '截止时间', value: dateOrDash(row.deadline) }, { label: '创建时间', value: dateOrDash(row.created_at) },
        { label: '关闭时间', value: dateOrDash(row.closed_at) }, { label: '关联检验', value: textOrDash(row.inspection_id) },
        { label: '物料', value: textOrDash(row.material_id) }, { label: '项目', value: textOrDash(row.project_id) },
        { label: '供应商', value: textOrDash(row.supplier_id) }, { label: '采购单', value: textOrDash(row.po_id) },
      ],
      record: row,
    })
  })
}

function arrivalItems(snapshot: QualitySnapshot | undefined, t: WorkbenchT): readonly QualityListItem[] {
  const inspections = rows(snapshot?.inspections), exceptions = rows(snapshot?.['quality-exceptions'])
  const dictionaries = snapshot?.dictionaries
  return rows(snapshot?.arrivals).map((row) => {
    const id = qualityText(row.id)
    const code = qualityText(row.code ?? row.arrival_no) || `到货 #${id}`
    const statusRaw = qualityText(row.status), status = statusOf(statusRaw, t)
    const inspectionStatus = dictionaryOrDash(row.inspection_status, 'shaoshi_inspection_status', t, dictionaries)
    const linkedInspections = inspections.filter(item => sameId(item.arrival_id, id))
    const linkedIds = new Set(linkedInspections.map(item => qualityText(item.id)))
    const linkedExceptions = exceptions.filter(item => linkedIds.has(qualityText(item.inspection_id)))
    const known = Object.entries(ARRIVAL_LABELS)
      .filter(([key]) => key !== 'id')
      .map(([key, label]) => ({ label, value: key === 'status' ? status : key === 'inspection_status' ? inspectionStatus
        : key === 'created_at' || key === 'updated_at'
          || key === 'arrival_date' || key === 'received_at' ? dateOrDash(row[key]) : textOrDash(row[key]) }))
      .filter(field => field.value !== '— — —')
    const fields = [
      ...known,
      { label: '到货记录标识', value: id },
      { label: '关联检验记录', value: linkedInspections.length === 0 ? '无'
        : `${linkedInspections.length} 条${linkedInspections.slice(0, 3).map(item => `（${qualityText(item.code) || qualityText(item.id)}）`).join('')}` },
      { label: '关联质量异常', value: linkedExceptions.length === 0 ? '无' : `${linkedExceptions.length} 条` },
    ]
    return buildItem({
      id, title: `到货 ${code}`, statusRaw, status, t,
      summary: `批次号：${textOrDash(row.batch_no)} · 状态：${status}`,
      meta: `供应商：${textOrDash(row.supplier_id ?? row.supplier_name)} · 物料：${textOrDash(row.material_id ?? row.material_name)} · 到货日期：${dateOrDash(row.arrival_date)}`,
      fields,
      record: row,
    })
  })
}

/** 生成四页签共用的台账投影。 */
export function buildQualityWorkspace(snapshot: QualitySnapshot | undefined, t: WorkbenchT): QualityWorkspace {
  return {
    inspections: inspectionItems(snapshot, t),
    plans: planItems(snapshot, t),
    ncm: ncmItems(snapshot, t),
    exceptions: exceptionItems(snapshot, t),
    arrivals: arrivalItems(snapshot, t),
  }
}
