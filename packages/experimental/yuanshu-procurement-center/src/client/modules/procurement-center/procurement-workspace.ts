/** 采购业务台账投影：把授权记录整理成列表卡片、详情字段与写操作上下文，不持有 React 或网络状态。 */
import type { ProcurementDashboardData, ProcurementRecord } from './dashboard-model.ts'
import type { ProcurementT, ReadResult } from './model.ts'
import { procurementDate, procurementNumber } from './viewmodel.ts'
import { procurementStatus } from './dashboard-labels.ts'
import { moneyCents } from './dashboard-viewmodel.ts'

/** 采购台账中的单个中文标签字段。 */
export interface ProcurementField { readonly label: string; readonly value: string }

/** 列表卡片与详情的只读投影；保留原始记录用于判断可执行动作与个人归属。 */
export interface ProcurementListItem {
  readonly id: string
  readonly title: string
  readonly status: string
  readonly statusValue: string
  readonly statusTone: 'accent' | 'warn' | 'ok' | 'neutral'
  readonly summary: string
  readonly meta: string
  readonly side?: string
  readonly fields: readonly ProcurementField[]
  readonly searchText: string
  readonly promptContext: string
  readonly record: ProcurementRecord
}

/** 请购、比价、报价、供应商与采购订单页签所需的列表数据。 */
export interface ProcurementWorkspace {
  readonly requisitions: readonly ProcurementListItem[]
  readonly comparisons: readonly ProcurementListItem[]
  readonly quotations: readonly ProcurementListItem[]
  readonly suppliers: readonly ProcurementListItem[]
  readonly orders: readonly ProcurementListItem[]
}

function rows(result: ReadResult<readonly ProcurementRecord[]> | undefined): readonly ProcurementRecord[] {
  return result?.state === 'ready' ? result.data : []
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

function textOrDash(value: unknown): string {
  const result = text(value)
  return result === '' ? '—' : result
}

function personOrUnassigned(value: unknown): string {
  const result = text(value)
  return result === '' || result === '0' ? '未分配' : `账号 #${result}`
}

function dateOrDash(value: unknown): string {
  const result = text(value)
  return result === '' ? '—' : procurementDate(result)
}

function amountText(record: ProcurementRecord, key: string): string {
  const cents = moneyCents(record[key])
  return cents === undefined ? '—' : procurementNumber(cents / 100, true)
}

function grossText(record: ProcurementRecord): string {
  const net = moneyCents(record.total_amount), tax = moneyCents(record.tax_amount)
  const gross = moneyCents(record.gross_amount)
  if (gross !== undefined) return procurementNumber(gross / 100, true)
  return net === undefined || tax === undefined ? '—' : procurementNumber((net + tax) / 100, true)
}

function toneOf(raw: string, fallback: ProcurementListItem['statusTone'] = 'neutral'): ProcurementListItem['statusTone'] {
  const value = raw.toLowerCase()
  if (['completed', 'closed', 'approved', 'confirmed', 'received', 'active', 'accepted'].includes(value)) return 'ok'
  if (['pending', 'draft', 'shipping', 'partial', 'overdue', 'rejected', 'cancelled', 'canceled', 'alert'].includes(value)) return 'warn'
  return raw === '' ? fallback : 'accent'
}

const URGENCY_LABELS: Readonly<Record<string, string>> = {
  urgent: '特急', high: '紧急', normal: '普通', low: '不急',
}

function urgencyLabel(value: unknown): string {
  const raw = text(value)
  return raw === '' ? '—' : URGENCY_LABELS[raw.toLowerCase()] ?? raw
}

const ADMISSION_LABELS: Readonly<Record<string, string>> = {
  pending: '待准入', approved: '已准入', rejected: '已驳回',
}

function admissionLabel(value: unknown): string {
  const raw = text(value)
  return raw === '' ? '—' : ADMISSION_LABELS[raw.toLowerCase()] ?? raw
}

const SUPPLIER_TYPE_LABELS: Readonly<Record<string, string>> = {
  material: '原材料', service: '服务', engineering: '工程', equipment: '设备', other: '其他',
}

function supplierTypeLabel(value: unknown): string {
  const raw = text(value)
  return raw === '' ? '—' : SUPPLIER_TYPE_LABELS[raw.toLowerCase()] ?? raw
}

function buildItem(input: {
  readonly id: string
  readonly title: string
  readonly statusRaw: string
  readonly status: string
  readonly tone: ProcurementListItem['statusTone']
  readonly summary: string
  readonly meta: string
  readonly side?: string | undefined
  readonly fields: readonly ProcurementField[]
  readonly record: ProcurementRecord
}): ProcurementListItem {
  const fields = input.fields.filter(field => field.value !== '')
  const searchText = [input.title, input.summary, input.meta, input.status, ...fields.map(field => `${field.label}:${field.value}`)]
    .join(' ').toLowerCase()
  const promptContext = `对象类型：${input.title}\n状态=${input.status}\n${fields.map(field => `${field.label}=${field.value}`).join('；')}`
  return {
    id: input.id, title: input.title, status: input.status, statusValue: input.statusRaw,
    statusTone: input.tone, summary: input.summary, meta: input.meta,
    ...(input.side === undefined ? {} : { side: input.side }),
    fields, searchText, promptContext, record: input.record,
  }
}

function requisitionItems(data: ProcurementDashboardData | undefined, t: ProcurementT): readonly ProcurementListItem[] {
  return rows(data?.requisitions).map((row) => {
    const id = text(row.id)
    const code = text(row.code ?? row.requisition_no) || `请购单 #${id}`
    const statusRaw = text(row.status), status = procurementStatus(statusRaw, t)
    const requiredDate = dateOrDash(row.required_date)
    return buildItem({
      id, title: code, statusRaw, status, tone: toneOf(statusRaw),
      summary: `用途：${textOrDash(row.purpose)} · 紧急程度：${urgencyLabel(row.urgency)} · 需求日期：${requiredDate}`,
      meta: `申请人：${personOrUnassigned(row.applicant_user_id)} · 审批人：${personOrUnassigned(row.approver_user_id)} · 创建：${dateOrDash(row.created_at)}`,
      side: requiredDate !== '—' ? requiredDate : undefined,
      fields: [
        { label: '请购单号', value: code }, { label: '状态', value: status }, { label: '请购用途', value: textOrDash(row.purpose) },
        { label: '紧急程度', value: urgencyLabel(row.urgency) }, { label: '需求日期', value: requiredDate },
        { label: '预算可用', value: amountText(row, 'budget_available') }, { label: '预估总额', value: amountText(row, 'total_amount') },
        { label: '申请部门', value: textOrDash(row.department_id) }, { label: '申请人', value: personOrUnassigned(row.applicant_user_id) },
        { label: '审批人', value: personOrUnassigned(row.approver_user_id) }, { label: '审批时间', value: dateOrDash(row.approved_at) },
        { label: '创建时间', value: dateOrDash(row.created_at) }, { label: '备注', value: textOrDash(row.remark) },
      ],
      record: row,
    })
  })
}

function comparisonItems(data: ProcurementDashboardData | undefined, t: ProcurementT): readonly ProcurementListItem[] {
  return rows(data?.comparisons).map((row) => {
    const id = text(row.id)
    const code = text(row.code) || `比价单 #${id}`
    const statusRaw = text(row.status), status = procurementStatus(statusRaw, t)
    return buildItem({
      id, title: code, statusRaw, status, tone: toneOf(statusRaw),
      summary: `关联请购：${textOrDash(row.pr_id)} · 选定供应商：${textOrDash(row.selected_supplier_id ?? row.supplier_name)}`,
      meta: `创建：${dateOrDash(row.created_at)} · 备注：${textOrDash(row.remark)}`,
      fields: [
        { label: '比价单号', value: code }, { label: '状态', value: status }, { label: '关联请购', value: textOrDash(row.pr_id) },
        { label: '选定供应商', value: textOrDash(row.selected_supplier_id ?? row.supplier_name) },
        { label: '创建时间', value: dateOrDash(row.created_at) }, { label: '更新时间', value: dateOrDash(row.updated_at) },
        { label: '备注', value: textOrDash(row.remark) },
      ],
      record: row,
    })
  })
}

// 报价单列表仅返回记录标识，逐行明细字段尚未提供；只展示已核对的记录标识，不推断金额、供应商或状态。
function quotationItems(data: ProcurementDashboardData | undefined): readonly ProcurementListItem[] {
  return rows(data?.quotations).map((row) => {
    const id = text(row.id)
    const title = `报价单 #${id}`
    return buildItem({
      id, title, statusRaw: '', status: '', tone: 'neutral',
      summary: '报价明细暂未提供，当前仅显示记录标识，不展示报价金额、供应商或状态。',
      meta: `记录编号：${textOrDash(row.id)}`,
      fields: [
        { label: '报价单编号', value: textOrDash(row.id) },
        { label: '明细信息', value: '暂未提供，暂不展示' },
      ],
      record: row,
    })
  })
}

function supplierItems(data: ProcurementDashboardData | undefined): readonly ProcurementListItem[] {
  return rows(data?.suppliers).map((row) => {
    const id = text(row.id)
    const name = text(row.name) || `供应商 #${id}`
    const admissionRaw = text(row.admission_status).toLowerCase()
    const admission = admissionLabel(row.admission_status)
    const tone: ProcurementListItem['statusTone'] = admissionRaw === 'approved' ? 'ok' : admissionRaw === 'pending' ? 'warn' : admissionRaw === 'rejected' ? 'warn' : 'neutral'
    const rating = (key: string) => text(row[key]) === '' ? '—' : textOrDash(row[key])
    return buildItem({
      id, title: name, statusRaw: admissionRaw, status: admission, tone,
      summary: `编码：${textOrDash(row.code)} · 类型：${supplierTypeLabel(row.supplier_type)} · 综合评分：${rating('total_score')}`,
      meta: `负责人：${personOrUnassigned(row.owner_user_id)} · 分类：${textOrDash(row.category)} · 联系人：${textOrDash(row.contact_person)}`,
      fields: [
        { label: '供应商名称', value: name }, { label: '编码', value: textOrDash(row.code) }, { label: '简称', value: textOrDash(row.short_name) },
        { label: '准入状态', value: admission }, { label: '综合评分', value: rating('total_score') },
        { label: '质量评分', value: rating('quality_rating') }, { label: '交付评分', value: rating('delivery_rating') },
        { label: '价格评分', value: rating('price_rating') }, { label: '服务评分', value: rating('service_rating') },
        { label: '供应商类型', value: supplierTypeLabel(row.supplier_type) }, { label: '分类', value: textOrDash(row.category) },
        { label: '负责人', value: personOrUnassigned(row.owner_user_id) }, { label: '联系人', value: textOrDash(row.contact_person) },
        { label: '联系电话', value: textOrDash(row.contact_phone) }, { label: '联系邮箱', value: textOrDash(row.contact_email) },
        { label: '地址', value: textOrDash(row.address) }, { label: '付款条件', value: textOrDash(row.payment_terms) },
        { label: '状态', value: text(row.status) === '1' ? '有效' : text(row.status) === '0' ? '停用' : textOrDash(row.status) },
        { label: '创建时间', value: dateOrDash(row.created_at) }, { label: '更新时间', value: dateOrDash(row.updated_at) },
        { label: '备注', value: textOrDash(row.remark) },
      ],
      record: row,
    })
  })
}

function orderItems(data: ProcurementDashboardData | undefined, t: ProcurementT): readonly ProcurementListItem[] {
  const detailed = rows(data?.details)
  const source = detailed.length > 0 || data?.details?.state === 'ready' ? detailed : rows(data?.orders)
  return source.map((row) => {
    const id = text(row.id)
    const code = text(row.code) || `采购订单 #${id}`
    const statusRaw = text(row.status), status = procurementStatus(statusRaw, t)
    const overdue = row.is_overdue === true
    const promised = dateOrDash(row.promised_date)
    const items = Array.isArray(row.items) ? row.items.length : undefined
    const tone: ProcurementListItem['statusTone'] = overdue ? 'warn' : statusRaw === 'completed' ? 'ok' : toneOf(statusRaw)
    return buildItem({
      id, title: code, statusRaw, status, tone,
      summary: `供应商：${textOrDash(row.supplier_name ?? row.supplier_id)} · 含税金额：${grossText(row)}${items === undefined ? '' : ` · 明细 ${items} 项`}`,
      meta: `下单：${dateOrDash(row.order_date)} · 承诺交期：${promised} · 买手：${personOrUnassigned(row.buyer_user_id)}${overdue ? ' · 已逾期' : ''}`,
      side: promised !== '—' ? promised : undefined,
      fields: [
        { label: '订单编码', value: code }, { label: '状态', value: status }, { label: '供应商', value: textOrDash(row.supplier_name ?? row.supplier_id) },
        { label: '买手', value: personOrUnassigned(row.buyer_user_id) }, { label: '下单日期', value: dateOrDash(row.order_date) },
        { label: '承诺交期', value: promised }, { label: '确认交期', value: dateOrDash(row.confirmed_delivery_date) },
        { label: '实际到货', value: dateOrDash(row.actual_delivery_date) }, { label: '含税金额', value: grossText(row) },
        { label: '未税金额', value: amountText(row, 'total_amount') }, { label: '税额', value: amountText(row, 'tax_amount') },
        { label: '币种', value: textOrDash(row.currency) }, { label: '风险等级', value: textOrDash(row.risk_level) },
        { label: '延期天数', value: textOrDash(row.delay_days) }, { label: '是否逾期', value: typeof row.is_overdue === 'boolean' ? (row.is_overdue ? '是' : '否') : '—' },
        { label: '关联请购', value: textOrDash(row.pr_id) }, { label: '合同', value: textOrDash(row.contract_code ?? row.contract_id) },
        { label: '项目', value: textOrDash(row.project_id) }, { label: '付款条件', value: textOrDash(row.payment_terms) },
        { label: '备注', value: textOrDash(row.remark) },
      ],
      record: row,
    })
  })
}

/**
 * 生成采购中心各页签共用的台账投影。
 * @param data - 采购综合数据快照。
 * @param t - 采购文案翻译函数。
 * @returns 请购、比价、报价、供应商与订单列表投影。
 */
export function buildProcurementWorkspace(data: ProcurementDashboardData | undefined, t: ProcurementT): ProcurementWorkspace {
  return {
    requisitions: requisitionItems(data, t),
    comparisons: comparisonItems(data, t),
    quotations: quotationItems(data),
    suppliers: supplierItems(data),
    orders: orderItems(data, t),
  }
}
