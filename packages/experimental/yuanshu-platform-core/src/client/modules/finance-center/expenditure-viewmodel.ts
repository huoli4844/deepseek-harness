/** 支出核对规则；只统计明确日期和人民币金额，不把核算、请购或合同金额当作付款。 */
import type { BusinessRecord } from '../../shared/business-collection.ts'
import { managementDate, managementId, managementMoneyCents } from '../../shared/management/values.ts'
import { periodContains, periodLabel } from '../../shared/management/period-viewmodel.ts'
import type { ManagementPeriod } from '../../shared/management/period-model.ts'
import { payrollDecision } from '../human-center/payroll-viewmodel.ts'
import type { ExpenditureBoard, ExpenditureEvidence } from './expenditure-model.ts'
import type { FinanceRead } from './model.ts'

function sourceNote(read: FinanceRead<unknown> | undefined): string {
  return read?.state === 'denied' ? '权限受限' : read?.state === 'failure' ? '读取失败' : '正在加载'
}
function category(row: BusinessRecord): string {
  return managementId(row.po_id) ? '采购付款' : '其他／待归类付款'
}
/** 月度工资仅显示应发核算参考，缺少实际付款与关联证据时不计入现金合计。 */
function salaryReference(evidence: ExpenditureEvidence | undefined, month: string, mode: ManagementPeriod) {
  if (evidence?.runs.state !== 'ready' || evidence.payroll.state !== 'ready') {
    return { amount: undefined, note: sourceNote(evidence?.runs.state === 'ready' ? evidence.payroll : evidence?.runs) }
  }
  const value = payrollDecision({ runs: { state: 'ready', data: evidence.runs.rows },
    payroll: { state: 'ready', data: evidence.payroll.rows }, people: { state: 'loading' }, projects: { state: 'loading' }, updated: '' }, month, mode)
  return { amount: value.reviewed === undefined ? undefined : BigInt(value.reviewed),
    note: '已复核月度应发工资；含代扣项，非实发金额，尚未与付款凭证关联，不计入支出合计' }
}
/** 已付按实际付款时间，待付按计划日期和批准余额；日期缺失、混币种或部分付款无法分期时不发布部分合计。 */
export function expenditureBoard(read: FinanceRead<BusinessRecord> | undefined, evidence: ExpenditureEvidence | undefined,
  month: string, mode: ManagementPeriod = 'month'): ExpenditureBoard {
  const title = mode === 'month' ? `${month} 本月支出` : `${periodLabel(month, mode)}支出`
  const salary = salaryReference(evidence, month, mode)
  if (read?.state !== 'ready') return { title, salary, paid: { amount: undefined, note: sourceNote(read) },
    pending: { amount: undefined, note: sourceNote(read) }, total: undefined, categories: [], exceptions: [] }
  const groups = new Map<string, { name: string; paid: bigint; pending: bigint }>()
  let paid = 0n, pending = 0n, paidKnown = true, pendingKnown = true, undated = 0, invalid = 0, awaiting = 0
  for (const row of read.rows) {
    if (['draft', 'rejected', 'cancelled'].includes(String(row.status))) continue
    if (row.status === 'pending') { awaiting++; continue }
    if (row.status !== 'approved' && row.status !== 'paid') { paidKnown = false; pendingKnown = false; invalid++; continue }
    const actual = managementMoneyCents(row.paid_amount), apply = managementMoneyCents(row.apply_amount)
    const actualMonth = managementDate(row.paid_at)?.slice(0, 7)
    const plannedMonth = managementDate(row.payment_date)?.slice(0, 7)
    const actualRelevant = actual !== 0n && (!actualMonth || periodContains(actualMonth, month, mode))
    const plannedRelevant = row.status === 'approved' && (!plannedMonth || periodContains(plannedMonth, month, mode))
    if (!actualRelevant && !plannedRelevant) continue
    const group = groups.get(category(row)) ?? { name: category(row), paid: 0n, pending: 0n }
    if (actualRelevant) {
      if (!actualMonth) { paidKnown = false; undated++ }
      else if (row.currency !== 'CNY' || actual === undefined || row.status !== 'paid') { paidKnown = false; invalid++ }
      else { paid += actual; group.paid += actual }
    }
    if (plannedRelevant) {
      if (!plannedMonth) { pendingKnown = false; undated++ }
      else if (row.currency !== 'CNY' || apply === undefined || actual === undefined || apply < actual) { pendingKnown = false; invalid++ }
      else { pending += apply - actual; group.pending += apply - actual }
    }
    groups.set(group.name, group)
  }
  const exceptions = [
    ...(undated ? [`${undated} 项付款日期信息缺失，无法完整归属期间`] : []),
    ...(invalid ? [`${invalid} 项币种、金额或分次付款明细待核实`] : []),
    ...(awaiting ? [`${awaiting} 笔待审批申请未计入已批准待支出`] : []),
  ]
  return { title, salary, paid: { amount: paidKnown ? paid : undefined,
    note: paidKnown ? '已付清申请的累计已付金额，按最终付款时间归集（人民币）' : '付款证据不完整，暂不发布部分合计' },
  pending: { amount: pendingKnown ? pending : undefined,
    note: pendingKnown ? '计划期间内已批准申请金额减已付金额（人民币）' : '付款计划不完整，暂不发布部分合计' },
  total: paidKnown && pendingKnown ? paid + pending : undefined,
  categories: paidKnown && pendingKnown ? [...groups.values()] : [], exceptions }
}
