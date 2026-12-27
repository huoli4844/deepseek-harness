/** 财务写操作入口：为付款回执、发票与项目预算构造字段、二次确认动作与请求体，不发起请求。 */
import { compactWriteBody, type BusinessWriteAction, type BusinessWriteField, type BusinessWriteValues } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { accessAllows, type PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinancePaymentTarget } from './finance-queue-model.ts'
import { positiveRecordId } from './finance-queue-helpers.ts'

/** 财务写操作所需的后台权限编码。 */
export const FINANCE_WRITE_PERMISSIONS = {
  recordPaymentReceipt: 'shaoshi.business.finance.payments:update',
  invoiceCreate: 'shaoshi.business.finance.invoices:create',
  invoiceUpdate: 'shaoshi.business.finance.invoices:update',
  budgetCreate: 'shaoshi.business.finance.budgets:create',
  budgetUpdate: 'shaoshi.business.finance.budgets:update',
} as const

/** 与宿主写代理白名单一致的写路径约束。 */
const PROJECT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u

/** 允许登记付款回执的付款申请状态：仅已审批待付款。 */
const RECEIPT_STATUS = 'approved'

function textValue(value: string | boolean | undefined): string {
  return typeof value === 'string' ? value : ''
}

/** 仅接受大于 0 的真实数值作为付款金额。 */
function paymentAmount(value: string | boolean | undefined): number {
  const raw = textValue(value).trim()
  if (raw === '') throw new Error('请填写付款金额。')
  const amount = Number(raw)
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('付款金额必须是大于 0 的真实数值。')
  return amount
}

/** 金额优先取申请记录的申请金额，缺失时取已付金额，不编造默认值。 */
function prefilledAmount(target: FinancePaymentTarget): string | undefined {
  if (target.applyAmount !== undefined) return String(target.applyAmount)
  if (target.paidAmount !== undefined) return String(target.paidAmount)
  return undefined
}

/**
 * 判断付款申请是否满足登记付款回执的前提。
 * @param target - 付款申请写操作目标。
 * @returns 记录编号有效且状态为已审批待付款时返回 true。
 */
export function canRecordPaymentReceipt(target: FinancePaymentTarget | undefined): boolean {
  return target?.recordId !== undefined && target.status === RECEIPT_STATUS
}

/**
 * 构造登记付款回执动作。
 * @param target - 已审批且编号有效的付款申请目标。
 * @returns 可交给通用写弹窗执行的动作描述。
 */
export function recordPaymentReceiptAction(target: FinancePaymentTarget): BusinessWriteAction {
  const id = target.recordId === undefined ? '' : String(target.recordId)
  const code = target.code ?? (id === '' ? '未编号' : `#${id}`)
  const amount = prefilledAmount(target)
  return {
    id: `payment-receipt:${id}`,
    title: `登记付款 · 付款申请 ${code}`,
    description: '登记实际付款金额、付款日期、银行回单号与依据备注；提交后由后台写入付款回执并更新付款申请。',
    submitLabel: '确认登记付款',
    successText: '付款回执已登记，正在重新读取财务数据。',
    note: '字段来自付款回执接口契约：金额必填且须为大于 0 的数值，其余字段留空时不提交；核销分配明细暂不提供编辑。',
    permission: FINANCE_WRITE_PERMISSIONS.recordPaymentReceipt,
    path: `/api/v1/apps/shaoshi/payment-requests/${id}/receipts`,
    method: 'POST',
    fields: [
      { name: 'amount', label: '付款金额', type: 'number', required: true, min: 0, step: 'any' },
      { name: 'paid_at', label: '付款日期', type: 'date' },
      { name: 'bank_reference', label: '银行回单号', type: 'text' },
      { name: 'evidence_note', label: '依据备注', type: 'textarea' },
    ],
    ...(amount === undefined ? {} : { initialValues: { amount } }),
    buildBody: (values: BusinessWriteValues) => ({
      amount: paymentAmount(values.amount),
      ...compactWriteBody({
        paid_at: textValue(values.paid_at),
        bank_reference: textValue(values.bank_reference),
        evidence_note: textValue(values.evidence_note),
      }),
    }),
  }
}

/**
 * 根据付款申请记录与当前账号权限决定是否提供登记付款回执，以及不可用时的边界说明。
 * @param target - 付款申请写操作目标；非付款申请记录为 undefined。
 * @param access - 当前员工身份与权限状态。
 * @returns 可用动作或不可用原因；非付款申请记录返回空对象。
 */
export function financePaymentActionView(target: FinancePaymentTarget | undefined, access: PersonalAccess | undefined): {
  readonly action?: BusinessWriteAction
  readonly hint?: string
} {
  if (target === undefined) return {}
  if (target.recordId === undefined) return { hint: '该付款申请记录缺少有效编号，暂不能登记付款。' }
  if (target.status !== RECEIPT_STATUS) {
    return {
      hint: target.status === undefined ? '该付款申请状态无法确认，暂不能登记付款。'
        : target.status === 'pending' ? '待审批的付款申请在审批通过后才能登记付款。'
          : '仅已审批待付款的付款申请可登记付款，当前状态不提供该操作。',
    }
  }
  if (!accessAllows(access, FINANCE_WRITE_PERMISSIONS.recordPaymentReceipt)) {
    return { hint: '当前账号未授予登记付款操作权限，或权限信息无法核实。' }
  }
  return { action: recordPaymentReceiptAction(target) }
}

function recordText(row: BusinessRecord | undefined, key: string): string {
  const value = row?.[key]
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

function recordDate(row: BusinessRecord, ...keys: readonly string[]): string {
  for (const key of keys) {
    const value = recordText(row, key)
    if (value !== '') return value.slice(0, 10)
  }
  return ''
}

function requiredWriteText(value: string | boolean | undefined, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(`请填写${label}。`)
  return value.trim()
}

function optionalAmount(value: string | boolean | undefined, label: string): number | undefined {
  const raw = textValue(value).trim()
  if (raw === '') return undefined
  const amount = Number(raw)
  if (!Number.isFinite(amount) || amount < 0) throw new Error(`${label}必须是非负数值。`)
  return amount
}

function optionalInteger(value: string | boolean | undefined, label: string, minimum: number): number | undefined {
  const amount = optionalAmount(value, label)
  if (amount === undefined) return undefined
  if (!Number.isInteger(amount) || amount < minimum) throw new Error(`${label}必须是大于等于 ${minimum} 的整数。`)
  return amount
}

function invoiceFields(): readonly BusinessWriteField[] {
  return [
    { name: 'invoice_no', label: '发票编号', type: 'text', required: true },
    { name: 'invoice_amount', label: '发票金额', type: 'number', required: true, min: 0, step: 'any' },
    { name: 'total_amount', label: '价税合计', type: 'number', min: 0, step: 'any' },
    { name: 'tax_amount', label: '税额', type: 'number', min: 0, step: 'any' },
    { name: 'tax_rate', label: '税率', type: 'number', min: 0, step: 'any' },
    { name: 'paid_amount', label: '已付金额', type: 'number', min: 0, step: 'any' },
    { name: 'invoice_date', label: '开票日期', type: 'date' },
    { name: 'invoice_type', label: '发票类型', type: 'text' },
    { name: 'contract_id', label: '合同标识', type: 'number', min: 1, step: '1' },
    { name: 'payment_request_id', label: '付款申请标识', type: 'number', min: 1, step: '1' },
    { name: 'po_id', label: '采购订单标识', type: 'number', min: 1, step: '1' },
    { name: 'counterparty_id', label: '往来单位标识', type: 'number', min: 0, step: '1' },
    { name: 'attachment_url', label: '附件地址', type: 'text' },
    { name: 'legacy_number', label: '旧版编号', type: 'text' },
  ]
}

function invoiceBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  const invoiceAmount = optionalAmount(values.invoice_amount, '发票金额')
  if (invoiceAmount === undefined) throw new Error('请填写发票金额。')
  const body: Record<string, unknown> = {
    invoice_no: requiredWriteText(values.invoice_no, '发票编号'),
    invoice_amount: invoiceAmount,
  }
  for (const [key, label] of [
    ['total_amount', '价税合计'], ['tax_amount', '税额'], ['tax_rate', '税率'], ['paid_amount', '已付金额'],
  ] as const) {
    const amount = optionalAmount(values[key], label)
    if (amount !== undefined) body[key] = amount
  }
  for (const [key, label, minimum] of [
    ['contract_id', '合同标识', 1], ['payment_request_id', '付款申请标识', 1],
    ['po_id', '采购订单标识', 1], ['counterparty_id', '往来单位标识', 0],
  ] as const) {
    const id = optionalInteger(values[key], label, minimum)
    if (id !== undefined) body[key] = id
  }
  for (const key of ['invoice_date', 'invoice_type', 'attachment_url', 'legacy_number'] as const) {
    const text = textValue(values[key]).trim()
    if (text !== '') body[key] = text
  }
  return body
}

function invoiceInitialValues(row: BusinessRecord): BusinessWriteValues {
  return {
    invoice_no: recordText(row, 'invoice_no') || recordText(row, 'code'),
    invoice_amount: recordText(row, 'invoice_amount') || recordText(row, 'total_amount'),
    total_amount: recordText(row, 'total_amount'),
    tax_amount: recordText(row, 'tax_amount'),
    tax_rate: recordText(row, 'tax_rate'),
    paid_amount: recordText(row, 'paid_amount'),
    invoice_date: recordDate(row, 'invoice_date', 'created_at'),
    invoice_type: recordText(row, 'invoice_type'),
    contract_id: recordText(row, 'contract_id'),
    payment_request_id: recordText(row, 'payment_request_id'),
    po_id: recordText(row, 'po_id'),
    counterparty_id: recordText(row, 'counterparty_id'),
    attachment_url: recordText(row, 'attachment_url'),
    legacy_number: recordText(row, 'legacy_number'),
  }
}

/**
 * 构造新建发票动作；字段来自发票请求体契约，编号与金额必填。
 * @returns 可交给通用写弹窗执行的发票新建动作。
 */
export function invoiceCreateAction(): BusinessWriteAction {
  return {
    id: 'invoice-create',
    title: '新建发票',
    description: '填写发票编号、发票金额、日期与关联单据；提交后由后台创建发票记录。',
    submitLabel: '确认创建发票',
    successText: '发票已创建，正在重新读取财务数据。',
    note: '字段来自发票请求体契约（invoicePayload）；发票编号与金额必填，其他字段留空则不提交。',
    permission: FINANCE_WRITE_PERMISSIONS.invoiceCreate,
    path: '/api/v1/apps/shaoshi/invoices',
    method: 'POST',
    fields: invoiceFields(),
    buildBody: invoiceBody,
  }
}

/**
 * 构造更新发票动作；仅提交已填写字段，编号与金额必填。
 * @param id - 发票记录标识。
 * @param row - 原发票记录，用于预填当前字段。
 * @returns 可交给通用写弹窗执行的发票更新动作。
 */
export function invoiceUpdateAction(id: number, row: BusinessRecord): BusinessWriteAction {
  const code = recordText(row, 'invoice_no') || recordText(row, 'code') || `#${id}`
  return {
    id: `invoice-update:${id}`,
    title: `更新发票 · ${code}`,
    description: '修改发票编号、发票金额、税额、日期及关联单据；提交后由后台更新发票记录。',
    submitLabel: '确认更新发票',
    successText: '发票已更新，正在重新读取财务数据。',
    note: '更新接口未声明固定字段，表单复用发票请求体字段（invoicePayload）；发票编号与金额必填，其他字段留空则不提交。',
    permission: FINANCE_WRITE_PERMISSIONS.invoiceUpdate,
    path: `/api/v1/apps/shaoshi/invoices/${id}`,
    method: 'PUT',
    fields: invoiceFields(),
    initialValues: invoiceInitialValues(row),
    buildBody: invoiceBody,
  }
}

/**
 * 根据当前账号权限判断是否可新建发票。
 * @param access - 当前员工身份与权限。
 * @returns 可执行新建动作或不可用原因。
 */
export function financeInvoiceCreateView(access: PersonalAccess | undefined): {
  readonly action?: BusinessWriteAction
  readonly hint?: string
} {
  if (!accessAllows(access, FINANCE_WRITE_PERMISSIONS.invoiceCreate)) {
    return { hint: '当前账号未授予发票新建操作权限，或权限信息无法核实。' }
  }
  return { action: invoiceCreateAction() }
}

/**
 * 根据发票记录与当前账号权限判断是否可更新发票。
 * @param row - 发票业务记录。
 * @param access - 当前员工身份与权限。
 * @returns 可执行更新动作或不可用原因。
 */
export function financeInvoiceActionView(row: BusinessRecord | undefined, access: PersonalAccess | undefined): {
  readonly action?: BusinessWriteAction
  readonly hint?: string
} {
  if (row === undefined) return {}
  const id = positiveRecordId(row.id)
  if (id === undefined) return { hint: '该发票记录缺少有效编号，暂不能更新发票。' }
  if (!accessAllows(access, FINANCE_WRITE_PERMISSIONS.invoiceUpdate)) {
    return { hint: '当前账号未授予发票更新操作权限，或权限信息无法核实。' }
  }
  return { action: invoiceUpdateAction(id, row) }
}

function budgetFields(): readonly BusinessWriteField[] {
  return [
    { name: 'category', label: '预算分类', type: 'text' },
    { name: 'budget_type', label: '预算类型', type: 'text' },
    { name: 'budget_amount', label: '预算金额', type: 'number', min: 0, step: 'any' },
    { name: 'committed_amount', label: '已承诺金额', type: 'number', min: 0, step: 'any' },
    { name: 'forecast_amount', label: '预测金额', type: 'number', min: 0, step: 'any' },
    { name: 'remark', label: '备注', type: 'textarea' },
  ]
}

function budgetBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  for (const [key, label] of [
    ['budget_amount', '预算金额'], ['committed_amount', '已承诺金额'], ['forecast_amount', '预测金额'],
  ] as const) {
    optionalAmount(values[key], label)
  }
  return compactWriteBody(values, ['budget_amount', 'committed_amount', 'forecast_amount'])
}

function budgetInitialValues(row: BusinessRecord): BusinessWriteValues {
  return {
    category: recordText(row, 'category'),
    budget_type: recordText(row, 'budget_type'),
    budget_amount: recordText(row, 'budget_amount'),
    committed_amount: recordText(row, 'committed_amount'),
    forecast_amount: recordText(row, 'forecast_amount'),
    remark: recordText(row, 'remark'),
  }
}

function financeBudgetAction(projectCode: string, row?: BusinessRecord): BusinessWriteAction {
  const id = row === undefined ? undefined : positiveRecordId(row.id)
  const base = `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}/budgets`
  return {
    id: row === undefined ? `budget-create:${projectCode}` : `budget-update:${projectCode}:${id ?? ''}`,
    title: row === undefined ? '新增项目预算' : `更新项目预算${recordText(row, 'category') === '' ? '' : ` · ${recordText(row, 'category')}`}`,
    description: row === undefined
      ? '填写预算分类、预算金额、已承诺金额与预测金额；提交后由后台创建预算记录。'
      : '修改预算分类、预算金额、已承诺金额、预测金额与备注；提交后由后台更新预算记录。',
    submitLabel: row === undefined ? '确认新增预算' : '确认更新预算',
    successText: row === undefined ? '项目预算已创建，正在重新读取财务数据。' : '项目预算已更新，正在重新读取财务数据。',
    note: '字段来自预算请求体契约（budgetPayload）；金额需为非负数值，未填写字段不提交。',
    permission: row === undefined ? FINANCE_WRITE_PERMISSIONS.budgetCreate : FINANCE_WRITE_PERMISSIONS.budgetUpdate,
    path: id === undefined ? base : `${base}/${id}`,
    method: row === undefined ? 'POST' : 'PUT',
    fields: budgetFields(),
    ...(row === undefined ? {} : { initialValues: budgetInitialValues(row) }),
    buildBody: budgetBody,
  }
}

/**
 * 根据项目编码与当前账号权限判断是否可为该项目新增预算。
 * @param projectCode - 项目编码。
 * @param access - 当前员工身份与权限。
 * @returns 可执行新建动作或不可用原因。
 */
export function financeBudgetCreateView(projectCode: string | undefined, access: PersonalAccess | undefined): {
  readonly action?: BusinessWriteAction
  readonly hint?: string
} {
  if (projectCode === undefined || !PROJECT_CODE_PATTERN.test(projectCode)) {
    return { hint: '当前项目缺少有效编码，暂不能新增预算。' }
  }
  if (!accessAllows(access, FINANCE_WRITE_PERMISSIONS.budgetCreate)) {
    return { hint: '当前账号未授予预算新增操作权限，或权限信息无法核实。' }
  }
  return { action: financeBudgetAction(projectCode) }
}

/**
 * 根据项目编码、预算记录与当前账号权限判断是否可更新预算。
 * @param projectCode - 项目编码。
 * @param row - 预算业务记录。
 * @param access - 当前员工身份与权限。
 * @returns 可执行更新动作或不可用原因。
 */
export function financeBudgetEditView(projectCode: string | undefined, row: BusinessRecord,
  access: PersonalAccess | undefined): {
  readonly action?: BusinessWriteAction
  readonly hint?: string
} {
  if (projectCode === undefined || !PROJECT_CODE_PATTERN.test(projectCode)) {
    return { hint: '当前项目缺少有效编码，暂不能更新预算。' }
  }
  if (positiveRecordId(row.id) === undefined) return { hint: '该预算记录缺少有效编号，暂不能更新预算。' }
  if (!accessAllows(access, FINANCE_WRITE_PERMISSIONS.budgetUpdate)) {
    return { hint: '当前账号未授予预算更新操作权限，或权限信息无法核实。' }
  }
  return { action: financeBudgetAction(projectCode, row) }
}
