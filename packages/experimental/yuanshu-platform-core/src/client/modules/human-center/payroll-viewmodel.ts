/** 月度薪酬核算分析；仅使用当前工资契约，不将应发工资解释为企业全部人力成本。 */
import type { ManagementPeriod } from '../../shared/management/period-model.ts'
import { periodContains } from '../../shared/management/period-viewmodel.ts'
import { managementId } from '../../shared/management/values.ts'
import type { BusinessRecord } from '../../shared/business-collection.ts'
import type { ArchiveRow } from '../../shared/ArchiveTable.tsx'
import type { HumanDecisionSnapshot } from './decision-model.ts'

/** 已验证的工资状态中文标签。 */
const statuses: Readonly<Record<string, string>> = {
  DRAFT: '草稿', CALCULATING: '计算中', PENDING_CONFIRM: '待确认', CONFIRMED: '已确认', PAID: '已发放', CLOSED: '已归档',
}
/** 金额以分读取，只接收安全整数，不将空值解释为零。 */
export function salaryCents(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/u.test(value))) return undefined
  const amount = Number(value)
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : undefined
}
/** 仅汇总全部可验证的金额。 */
export function verifiedSalary(rows: readonly BusinessRecord[]): number | undefined {
  const amounts = rows.map(row => salaryCents(row.gross_cents))
  if (!amounts.length || amounts.some(value => value === undefined)) return undefined
  const sum = amounts.reduce<number>((total, value) => total + (value ?? 0), 0)
  return Number.isSafeInteger(sum) ? sum : undefined
}
function staffCount(rows: readonly BusinessRecord[]): number | undefined {
  return rows.every(row => managementId(row.employee_id)) ? new Set(rows.map(row => managementId(row.employee_id))).size : undefined
}
/** 工资批次按月份关联工资明细；年终奖和离职结算不混入月度工资。 */
export function payrollDecision(snapshot: HumanDecisionSnapshot | undefined, month: string, mode: ManagementPeriod = 'month') {
  const runs = snapshot?.runs, payroll = snapshot?.payroll
  if (runs?.state !== 'ready' || payroll?.state !== 'ready') return { rows: [], gross: undefined, reviewed: undefined, staff: undefined }
  const selected = runs.data.filter(row => periodContains(row.period, month, mode) && row.run_type === 'MONTHLY')
  const ids = new Set(selected.map(row => String(row.id)))
  const items = payroll.data.filter(row => ids.has(String(row.run_id)))
  const reviewedRuns = new Set(selected.filter(row => ['CONFIRMED', 'PAID', 'CLOSED'].includes(String(row.status))).map(row => String(row.id)))
  const reviewed = items.filter(row => reviewedRuns.has(String(row.run_id)) && ['REVIEWED', 'LOCKED'].includes(String(row.status)))
  const rows: readonly ArchiveRow[] = selected.map((run) => {
    const related = items.filter(item => String(item.run_id) === String(run.id))
    const gross = verifiedSalary(related)
    return { key: String(run.id), cells: { batch: String(run.run_no ?? run.id), period: String(run.period),
      status: statuses[String(run.status)] ?? '状态待核实', people: staffCount(related),
      gross: gross === undefined ? undefined : gross / 100, pending: related.filter(item => item.status === 'DRAFT').length } }
  })
  return { rows, gross: verifiedSalary(items), reviewed: verifiedSalary(reviewed),
    staff: staffCount(items) }
}
