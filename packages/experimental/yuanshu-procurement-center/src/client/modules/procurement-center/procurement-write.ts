/** 采购写操作入口：为请购新建/编辑、订单交付确认与跟进记录构造字段、二次确认动作和请求体。 */
import { compactWriteBody, type BusinessWriteAction, type BusinessWriteValues } from '../../shared/business-write.ts'
import { accessAllows, type PersonalAccess } from '../../shared/personal-identity.ts'
import type { ProcurementListItem } from './procurement-workspace.ts'

/** 采购业务写操作所需的后台权限编码。 */
export const PROCUREMENT_WRITE_PERMISSIONS = {
  requisitionCreate: 'shaoshi.business.procurement.requisitions:create',
  requisitionUpdate: 'shaoshi.business.procurement.requisitions:update',
  orderUpdate: 'shaoshi.business.procurement.orders:update',
  followupCreate: 'shaoshi.business.procurement.deliveries:create',
} as const

const URGENCY_OPTIONS = [
  { value: 'urgent', label: '特急' }, { value: 'high', label: '紧急' },
  { value: 'normal', label: '普通' }, { value: 'low', label: '不急' },
] as const

const EDITABLE_STATUSES = new Set(['draft', 'pending'])
const ENDED_ORDER_STATUSES = new Set(['completed', 'cancelled', 'canceled', 'rejected', 'closed'])

function recordText(record: Readonly<Record<string, unknown>>, key: string): string {
  const value = record[key]
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function numericId(value: unknown): string | undefined {
  const raw = recordText({ value }, 'value')
  return /^[1-9]\d*$/u.test(raw) ? raw : undefined
}

function requisitionBaseFields() {
  return [
    { name: 'purpose', label: '请购用途', type: 'text' as const, required: true, placeholder: '说明请购用途' },
    { name: 'urgency', label: '紧急程度', type: 'select' as const, options: URGENCY_OPTIONS },
    { name: 'required_date', label: '需求日期', type: 'date' as const },
    { name: 'budget_available', label: '预算可用金额', type: 'number' as const, min: 0, step: 'any' },
    { name: 'remark', label: '备注', type: 'textarea' as const },
  ]
}

function requisitionInitialValues(item: ProcurementListItem): BusinessWriteValues {
  const record = item.record
  const budget = recordText(record, 'budget_available')
  return {
    purpose: recordText(record, 'purpose'),
    urgency: recordText(record, 'urgency').toLowerCase(),
    required_date: recordText(record, 'required_date').slice(0, 10),
    budget_available: budget,
    remark: recordText(record, 'remark'),
  }
}

/** 构造新建请购动作；明细行字段仅在选择填写后进入 items 数组。 */
export function requisitionCreateAction(): BusinessWriteAction {
  return {
    id: 'requisition-create',
    title: '新建请购',
    description: '填写请购基本信息；如已明确物料，可同时填写一行请购明细。',
    submitLabel: '确认创建请购',
    successText: '请购单已创建，正在重新读取采购数据。',
    note: '状态与审批由后台流程处理；明细行字段对应当前请购请求体 items 数组。',
    permission: PROCUREMENT_WRITE_PERMISSIONS.requisitionCreate,
    path: '/api/v1/apps/shaoshi/requisitions',
    method: 'POST',
    fields: [
      ...requisitionBaseFields(),
      { name: 'item_material_name', label: '明细：物料名称（可选）', type: 'text' },
      { name: 'item_quantity', label: '明细：数量（可选）', type: 'number', min: 0, step: 'any' },
      { name: 'item_unit', label: '明细：单位（可选）', type: 'text' },
      { name: 'item_estimated_price', label: '明细：预估单价（可选）', type: 'number', min: 0, step: 'any' },
    ],
    buildBody: (values) => {
      const body = { ...compactWriteBody(values, ['budget_available', 'item_quantity', 'item_estimated_price']) }
      const materialName = body.item_material_name, quantity = body.item_quantity, unit = body.item_unit
      const price = body.item_estimated_price
      delete body.item_material_name; delete body.item_quantity; delete body.item_unit; delete body.item_estimated_price
      const item: Record<string, unknown> = {}
      if (typeof materialName === 'string' && materialName !== '') item.material_name = materialName
      if (quantity !== undefined) item.quantity = quantity
      if (typeof unit === 'string' && unit !== '') item.unit = unit
      if (price !== undefined) item.estimated_price = price
      if (Object.keys(item).length > 0) body.items = [item]
      return body
    },
  }
}

/** 判断请购单当前是否可编辑。 */
export function canEditRequisition(item: ProcurementListItem): boolean {
  return numericId(item.record.id) !== undefined && EDITABLE_STATUSES.has(recordText(item.record, 'status').toLowerCase())
}

/** 构造编辑请购动作；只提交基础字段，不改变状态与明细。 */
export function requisitionEditAction(item: ProcurementListItem): BusinessWriteAction {
  const id = numericId(item.record.id) ?? ''
  return {
    id: `requisition-edit:${id}`,
    title: `编辑请购 · ${item.title}`,
    description: '修改请购用途、紧急程度、需求日期、预算可用金额与备注；提交后由后台校验当前状态。',
    submitLabel: '确认保存请购',
    successText: '请购单已更新，正在重新读取采购数据。',
    note: '仅草稿或待审批状态提供编辑入口；状态与明细不在本表单中修改。',
    permission: PROCUREMENT_WRITE_PERMISSIONS.requisitionUpdate,
    path: `/api/v1/apps/shaoshi/requisitions/${id}`,
    method: 'PUT',
    fields: requisitionBaseFields(),
    initialValues: requisitionInitialValues(item),
    buildBody: values => compactWriteBody(values, ['budget_available']),
  }
}

/** 判断采购订单当前是否可确认交付。 */
export function canConfirmDelivery(item: ProcurementListItem): boolean {
  return numericId(item.record.id) !== undefined && !ENDED_ORDER_STATUSES.has(recordText(item.record, 'status').toLowerCase())
}

/** 判断采购订单当前是否可新增跟进记录。 */
export function canAddFollowup(item: ProcurementListItem): boolean {
  const status = recordText(item.record, 'status').toLowerCase()
  return numericId(item.record.id) !== undefined && status !== 'cancelled' && status !== 'canceled' && status !== 'closed'
}

/** 构造订单交付确认动作。 */
export function orderDeliveryAction(item: ProcurementListItem): BusinessWriteAction {
  const id = numericId(item.record.id) ?? ''
  return {
    id: `order-delivery:${id}`,
    title: `交付确认 · ${item.title}`,
    description: '确认供应商交期与风险等级；提交后由后台重算是否逾期与延期天数。',
    submitLabel: '确认交付信息',
    successText: '交付信息已提交，正在重新读取采购订单。',
    note: '字段对应后台交付确认接口；交期填写日期，风险等级按后台原值填写。',
    permission: PROCUREMENT_WRITE_PERMISSIONS.orderUpdate,
    path: `/api/v1/apps/shaoshi/purchase-orders/${id}/delivery`,
    method: 'PUT',
    fields: [
      { name: 'confirmed_delivery_date', label: '确认交期', type: 'date' },
      { name: 'risk_level', label: '风险等级', type: 'text', placeholder: '按后台风险等级原值填写' },
      { name: 'remark', label: '备注', type: 'textarea' },
    ],
    initialValues: {
      confirmed_delivery_date: recordText(item.record, 'confirmed_delivery_date').slice(0, 10),
      risk_level: recordText(item.record, 'risk_level'),
      remark: recordText(item.record, 'remark'),
    },
    buildBody: values => compactWriteBody(values),
  }
}

/** 构造新增交付跟进动作。 */
export function orderFollowupAction(item: ProcurementListItem): BusinessWriteAction {
  const id = numericId(item.record.id) ?? ''
  return {
    id: `order-followup:${id}`,
    title: `新增跟进 · ${item.title}`,
    description: '记录本次与供应商的交付沟通内容、方式、回复以及下次跟进日期。',
    submitLabel: '确认保存跟进',
    successText: '交付跟进已保存，正在重新读取采购订单。',
    note: '跟进内容为必填；其余字段按实际沟通情况填写，未填写项不会提交。',
    permission: PROCUREMENT_WRITE_PERMISSIONS.followupCreate,
    path: `/api/v1/apps/shaoshi/purchase-orders/${id}/followups`,
    method: 'POST',
    fields: [
      { name: 'content', label: '跟进内容', type: 'textarea', required: true },
      { name: 'followup_date', label: '跟进日期', type: 'date' },
      { name: 'next_followup_date', label: '下次跟进日期', type: 'date' },
      { name: 'method', label: '跟进方式', type: 'text', placeholder: '例如 电话、邮件、会议' },
      { name: 'contact_name', label: '供应商联系人', type: 'text' },
      { name: 'supplier_response', label: '供应商回复', type: 'text' },
      { name: 'new_risk_level', label: '更新后风险等级', type: 'text' },
      { name: 'confirmed_delivery', label: '供应商确认交期', type: 'text', placeholder: '按后台原值填写，例如 2026-01-01' },
    ],
    buildBody: values => compactWriteBody(values),
  }
}

/** 一条可执行的采购写操作及其按钮文案。 */
export interface ProcurementActionEntry {
  readonly label: string
  readonly action: BusinessWriteAction
}

/** 当前采购对象可用的写操作与不可用原因。 */
export interface ProcurementActionView {
  readonly actions: readonly ProcurementActionEntry[]
  readonly hint?: string
}

/**
 * 根据对象类型、状态与当前账号权限决定可用写操作。
 * @param item - 请购、订单或供应商台账条目。
 * @param kind - 对象类型。
 * @param access - 当前员工身份与权限。
 * @returns 可用动作列表及不可用原因。
 */
export function procurementActionView(item: ProcurementListItem, kind: 'order' | 'requisition' | 'supplier',
  access: PersonalAccess | undefined): ProcurementActionView {
  if (kind === 'supplier') return { actions: [] }
  if (kind === 'requisition') {
    if (!canEditRequisition(item)) return { actions: [], hint: '仅草稿或待审批状态的请购单提供编辑入口。' }
    if (!accessAllows(access, PROCUREMENT_WRITE_PERMISSIONS.requisitionUpdate)) {
      return { actions: [], hint: '当前账号未授予请购编辑操作权限。' }
    }
    return { actions: [{ label: '编辑请购', action: requisitionEditAction(item) }] }
  }
  const actions: ProcurementActionEntry[] = []
  const hints: string[] = []
  if (canConfirmDelivery(item)) {
    if (accessAllows(access, PROCUREMENT_WRITE_PERMISSIONS.orderUpdate)) actions.push({ label: '交付确认', action: orderDeliveryAction(item) })
    else hints.push('当前账号未授予订单交付确认权限。')
  }
  if (canAddFollowup(item)) {
    if (accessAllows(access, PROCUREMENT_WRITE_PERMISSIONS.followupCreate)) actions.push({ label: '新增跟进', action: orderFollowupAction(item) })
    else hints.push('当前账号未授予交付跟进新增权限。')
  }
  if (actions.length === 0 && hints.length === 0) hints.push('订单已完结或已取消，不再提供交付确认与跟进入口。')
  return { actions, ...(hints.length === 0 ? {} : { hint: hints.join(' ') }) }
}
