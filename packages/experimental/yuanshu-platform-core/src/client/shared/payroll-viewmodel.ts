/** 月度薪酬核算分析；财务与人力共用，不将应发工资解释为企业全部人力成本。 */
import type { ManagementPeriod } from './management/period-model.ts'
import { periodContains } from './management/period-viewmodel.ts'
import { managementId } from './management/values.ts'
import type { BusinessRecord } from './business-collection.ts'
import type { ArchiveRow } from './ArchiveTable.tsx'

/** 单一数据源读取状态；只声明薪酬计算需要的最小字段。 */
export type PayrollRead = { readonly state: 'ready'; readonly data: readonly BusinessRecord[] }
  | { readonly state: 'loading' | 'denied' | 'failure' }

/** 薪酬计算接受的最小快照结构；与人力完整决策快照结构兼容。 */
export interface PayrollSnapshotLike {
  readonly runs?: PayrollRead | undefined
  readonly payroll?: PayrollRead | undefined
}

/** 已验证的工资状态中文标签。 */
const statuses: Readonly<Record<string, string>> = {
  DRAFT: '草稿', CALCULATING: '计算中', PENDING_CONFIRM: '待确认', CONFIRMED: '已确认', PAID: '已发放', CLOSED: '已归档',
}

/**
 * 金额以分读取，只接收安全整数，不将空值解释为零。
 * @param value - 后台返回的金额字段。
 * @returns 安全整数分值，缺失或无效时返回 undefined。
 */
export function salaryCents(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^\d+$/u.test(value))) return undefined
  const amount = Number(value)
  return Number.isSafeInteger(amount) && amount >= 0 ? amount : undefined
}

/**
 * 仅汇总全部可验证的金额。
 * @param rows - 工资明细记录。
 * @returns 全部分值均可核实时的合计分值，否则返回 undefined。
 */
export function verifiedSalary(rows: readonly BusinessRecord[]): number | undefined {
  const amounts = rows.map(row => salaryCents(row.gross_cents))
  if (!amounts.length || amounts.some(value => value === undefined)) return undefined
  const sum = amounts.reduce<number>((total, value) => total + (value ?? 0), 0)
  return Number.isSafeInteger(sum) ? sum : undefined
}

interface PayrollDecision {
  readonly rows: readonly ArchiveRow[]
  readonly gross: number | undefined
  readonly reviewed: number | undefined
  readonly staff: number | undefined
}

function staffCount(rows: readonly BusinessRecord[]): number | undefined {
  return rows.every(row => managementId(row.employee_id)) ? new Set(rows.map(row => managementId(row.employee_id))).size : undefined
}

/**
 * 工资批次按月份关联工资明细；年终奖和离职结算不混入月度工资。
 * @param snapshot - 包含工资批次与工资明细的数据快照。
 * @param month - 所选月份。
 * @param mode - 期间口径，默认为单月。
 * @returns 工资批次行及已核实金额、人数汇总。
 */
export function payrollDecision(snapshot: PayrollSnapshotLike | undefined, month: string,
  mode: ManagementPeriod = 'month'): PayrollDecision {
  const runs = snapshot?.runs
  const payroll = snapshot?.payroll
  if (runs?.state !== 'ready' || payroll?.state !== 'ready') {
    return { rows: [], gross: undefined, reviewed: undefined, staff: undefined }
  }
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
