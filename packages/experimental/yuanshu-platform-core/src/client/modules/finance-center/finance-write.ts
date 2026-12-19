/** 财务写操作入口：为已审批付款申请构造登记付款回执的字段、二次确认动作与请求体，不发起请求。 */
import { compactWriteBody, type BusinessWriteAction, type BusinessWriteValues } from '../../shared/business-write.ts'
import { accessAllows, type PersonalAccess } from '../../shared/personal-identity.ts'
import type { FinancePaymentTarget } from './finance-queue-model.ts'

/** 登记付款回执所需的后台权限编码。 */
export const FINANCE_WRITE_PERMISSIONS = {
  recordPaymentReceipt: 'shaoshi.business.finance.payments:update',
} as const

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
