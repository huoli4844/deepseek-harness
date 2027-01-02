/** 常用办理写操作描述：按正式接口契约构造请购与报销表单字段和请求体，不执行网络请求。 */
import {
  compactWriteBody,
  type BusinessWriteAction,
  type BusinessWriteValues,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { AFFAIRS_PERMISSIONS } from './affairs-viewmodel.ts'

/** 请购紧急程度字典 ss_requisition_urgency 的提交值与中文含义。 */
const URGENCY_OPTIONS = [
  { value: 'urgent', label: '特急' },
  { value: 'high', label: '紧急' },
  { value: 'normal', label: '普通' },
  { value: 'low', label: '不急' },
] as const

/**
 * 构造新建请购请求体；明细字段仅在填写后进入 items 数组。
 * @param values - 表单取值。
 * @returns 符合 requisitionPayload 的请求体。
 */
export function buildRequisitionBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  const body = { ...compactWriteBody(values, ['budget_available', 'item_quantity', 'item_estimated_price']) }
  const materialName = body.item_material_name
  const quantity = body.item_quantity
  const unit = body.item_unit
  const price = body.item_estimated_price
  delete body.item_material_name
  delete body.item_quantity
  delete body.item_unit
  delete body.item_estimated_price
  const item: Record<string, unknown> = {}
  if (typeof materialName === 'string' && materialName !== '') item.material_name = materialName
  if (quantity !== undefined) item.quantity = quantity
  if (typeof unit === 'string' && unit !== '') item.unit = unit
  if (price !== undefined) item.estimated_price = price
  if (Object.keys(item).length > 0) body.items = [item]
  return body
}

/**
 * 构造请购申请动作；字段来自 requisitionPayload 与 requisitionItemPayload。
 * @returns 请购新建写操作描述。
 */
export function requisitionCreateAction(): BusinessWriteAction {
  return {
    id: 'affairs-requisition-create',
    title: '发起请购申请',
    description: '填写请购基本信息；如已明确物料，可同时填写一行请购明细。',
    submitLabel: '确认提交请购',
    successText: '请购单已创建。',
    note: '状态与审批由现有审批流程处理；提交前请核对申请内容。',
    permission: AFFAIRS_PERMISSIONS.requisitionCreate,
    path: '/api/v1/apps/shaoshi/requisitions',
    method: 'POST',
    fields: [
      { name: 'purpose', label: '请购用途', type: 'text', required: true, placeholder: '说明请购用途' },
      { name: 'urgency', label: '紧急程度', type: 'select', options: URGENCY_OPTIONS },
      { name: 'required_date', label: '需求日期', type: 'date' },
      { name: 'budget_available', label: '预算可用金额', type: 'number', min: 0, step: 'any' },
      { name: 'remark', label: '备注', type: 'textarea' },
      { name: 'item_material_name', label: '明细：物料名称（可选）', type: 'text' },
      { name: 'item_quantity', label: '明细：数量（可选）', type: 'number', min: 0, step: 'any' },
      { name: 'item_unit', label: '明细：单位（可选）', type: 'text' },
      { name: 'item_estimated_price', label: '明细：预估单价（可选）', type: 'number', min: 0, step: 'any' },
    ],
    buildBody: buildRequisitionBody,
  }
}

/** 报销申请拆分的两个请求体：主单与首条费用明细。 */
export interface ExpenseBodies {
  readonly report: Readonly<Record<string, unknown>>
  readonly line: Readonly<Record<string, unknown>>
}

/**
 * 构造报销主单与明细请求体；字段来自 expenseReportInput 与 ShaoshiExpenseLineCreate。
 * @param values - 表单取值。
 * @returns 主单与明细请求体。
 */
export function buildExpenseBodies(values: BusinessWriteValues): ExpenseBodies {
  const text = (name: string): string => {
    const value = values[name]
    return typeof value === 'string' ? value.trim() : ''
  }
  const report: Record<string, unknown> = {}
  const reason = text('reason')
  if (reason !== '') report.reason = reason
  const expenseDate = text('expense_date')
  if (expenseDate !== '') report.expense_date = expenseDate
  const currency = text('currency')
  if (currency !== '') report.currency = currency
  const line: Record<string, unknown> = {}
  const amount = Number(text('total_amount'))
  if (Number.isFinite(amount)) line.total_amount = amount
  const category = text('expense_category')
  if (category !== '') line.expense_category = category
  const description = text('description')
  if (description !== '') line.description = description
  if (expenseDate !== '') line.expense_date = expenseDate
  line.confirm = values.confirm === true
  return { report, line }
}

/**
 * 构造报销申请动作；一次表单依次创建主单、首条明细并提交。
 * @returns 报销申请写操作描述。
 */
export function expenseCreateAction(): BusinessWriteAction {
  return {
    id: 'affairs-expense-create',
    title: '发起报销申请',
    description: '填写报销单基本信息与一条费用明细；确认后依次创建报销单、登记明细并提交审批。',
    submitLabel: '确认提交报销申请',
    successText: '报销申请已提交。',
    note: '报销金额须大于零且最多两位小数；提交前请核对费用内容。',
    permission: AFFAIRS_PERMISSIONS.expenseCreate,
    path: '/api/v1/apps/shaoshi/expense-reports',
    method: 'POST',
    fields: [
      { name: 'reason', label: '报销事由', type: 'text', required: true, placeholder: '说明报销事由' },
      { name: 'expense_date', label: '费用日期', type: 'date' },
      { name: 'currency', label: '币种（可选，如 CNY）', type: 'text', placeholder: 'CNY' },
      { name: 'expense_category', label: '费用分类', type: 'text', placeholder: '按后台费用类别填写' },
      { name: 'total_amount', label: '报销金额', type: 'number', required: true, min: 0, step: '0.01' },
      { name: 'description', label: '费用说明', type: 'textarea' },
      { name: 'confirm', label: '我已核对费用明细', type: 'checkbox' },
    ],
    buildBody: values => buildExpenseBodies(values).report,
  }
}
