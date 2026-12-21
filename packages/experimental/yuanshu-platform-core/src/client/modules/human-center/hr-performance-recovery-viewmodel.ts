/** 改进任务与补救补发视图模型：基于改进计划、改进任务与补救补发字段展示状态、超期与金额。 */
import {
  dateOnly, daysFromToday, fieldDisplay, formatCents, localDateText, numericValue, referenceLabel, rowId, scalarText,
  statusRaw, statusText, timestampText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import type {
  HrDeepStat,
  HrImprovementTaskRow,
  HrPerformanceRecoveryModel,
  HrRecoveryRow,
} from './hr-performance-deep-model.ts'

const EMPTY = '— — —'

/** 改进任务与补救补发输入：各资源数据块可能因权限或失败而缺失。 */
export interface HrPerformanceRecoveryInput {
  readonly plans?: readonly HrRecordRow[] | undefined
  readonly tasks?: readonly HrRecordRow[] | undefined
  readonly recoveries?: readonly HrRecordRow[] | undefined
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
}

function personOrDash(schema: HrResourceSchema | undefined, row: HrRecordRow, field: string, prefix: string): string {
  const reference = referenceLabel(row, field)
  if (reference !== undefined) return reference
  const value = fieldDisplay(schema, row, field)
  if (value === undefined || value === '') return '—'
  return value.startsWith(prefix) ? value : `${prefix} #${value}`
}

function stateLabel(schema: HrResourceSchema | undefined, row: HrRecordRow): string {
  return statusText(schema, row) ?? statusRaw(schema, row) ?? '状态未知'
}

function stat(id: string, label: string, value: string, note: string, tone: HrDeepStat['tone']): HrDeepStat {
  return { id, label, value, note, tone }
}

function moneyText(value: unknown): string {
  const formatted = formatCents(value)
  return formatted === undefined ? '—' : `${formatted} 元`
}

/**
 * 生成改进任务与补救补发模型；按截止日判断超期，并按批准字段汇总补发金额。
 * @param input - 改进计划、改进任务、补救补发、schema 与今天日期。
 * @returns 改进任务与补救补发视图模型。
 */
export function hrPerformanceRecovery(input: HrPerformanceRecoveryInput): HrPerformanceRecoveryModel {
  const today = input.today ?? localDateText()
  const planSchema = input.schemaMap['improvement-plans']
  const taskSchema = input.schemaMap['improvement-tasks']
  const recoverySchema = input.schemaMap['performance-recoveries']
  const plans = input.plans
  const tasks = input.tasks
  const recoveries = input.recoveries
  const plansById = new Map((plans ?? []).flatMap((row) => {
    const id = rowId(row)
    return id === undefined ? [] : [[id, row] as const]
  }))
  const unfinished = tasks?.filter(row => statusRaw(taskSchema, row) !== 'COMPLETED').length
  const overdue = tasks?.filter((row) => {
    if (statusRaw(taskSchema, row) === 'COMPLETED') return false
    const due = dateOnly(row.due_date)
    return due !== undefined && (daysFromToday(due, today) ?? 0) < 0
  }).length
  const missingEvidence = tasks?.filter(row => scalarText(row.evidence_ref) === undefined).length
  const pendingApproval = recoveries?.filter((row) => {
    const status = statusRaw(recoverySchema, row)
    return status === 'PENDING_REVIEW' || status === 'PENDING_CEO'
  }).length
  const settled = recoveries?.filter((row) => {
    const status = statusRaw(recoverySchema, row)
    return status === 'APPROVED' || status === 'PAID'
  })
  const approvedAmount = settled === undefined || settled.length === 0 ? undefined
    : settled.every(row => numericValue(row.approved_amount_cents) !== undefined)
      ? formatCents(settled.reduce((sum, row) => sum + (numericValue(row.approved_amount_cents) ?? 0), 0))
      : undefined
  const redline = recoveries === undefined ? undefined : recoveries.filter((row) => {
    const flag = row.redline_flag === true || row.redline_flag === 'true'
    return flag || statusRaw(recoverySchema, row) === 'INELIGIBLE'
      || scalarText(row.eligibility_result) === 'INELIGIBLE'
  }).length
  const stats: readonly HrDeepStat[] = [
    stat('plans', '改进计划', plans === undefined ? EMPTY : String(plans.length),
      '当前可见改进计划总数', plans === undefined ? 'neutral' : 'accent'),
    stat('tasks', '改进任务', tasks === undefined ? EMPTY : String(tasks.length),
      '当前可见改进任务总数', tasks === undefined ? 'neutral' : 'accent'),
    stat('unfinished', '未完成任务', unfinished === undefined ? EMPTY : String(unfinished),
      '任务状态不是已完成', unfinished !== undefined && unfinished > 0 ? 'warn' : 'neutral'),
    stat('overdue', '超期任务', overdue === undefined ? EMPTY : String(overdue),
      '未完成且已超过截止日', overdue !== undefined && overdue > 0 ? 'warn' : 'neutral'),
    stat('recoveries', '补发申请', recoveries === undefined ? EMPTY : String(recoveries.length),
      '当前可见补救补发记录', recoveries === undefined ? 'neutral' : 'accent'),
    stat('pending-approval', '待复核/待审批', pendingApproval === undefined ? EMPTY : String(pendingApproval),
      '状态为待复核或待 CEO 审批', pendingApproval !== undefined && pendingApproval > 0 ? 'warn' : 'neutral'),
    stat('settled', '已批准/已发放', settled === undefined ? EMPTY : String(settled.length),
      '状态为已批准或已发放', 'neutral'),
    stat('approved-amount', '已批准金额', approvedAmount === undefined ? EMPTY : `${approvedAmount} 元`,
      settled === undefined || settled.length === 0 ? '暂无已批准或已发放记录'
        : approvedAmount === undefined ? '存在缺批准金额记录，不汇总' : '按已批准或已发放记录的批准金额汇总',
      approvedAmount === undefined ? 'neutral' : 'accent'),
    stat('redline', '红线/认定未达成', redline === undefined ? EMPTY : String(redline),
      '触及红线或补救认定未达成', redline !== undefined && redline > 0 ? 'warn' : 'neutral'),
  ]
  const taskRows: readonly HrImprovementTaskRow[] = (tasks ?? []).map((row, index) => {
    const plan = plansById.get(scalarText(row.plan_id) ?? '')
    const dueDate = dateOnly(row.due_date)
    const statusRawValue = statusRaw(taskSchema, row)
    const isOverdue = dueDate !== undefined && statusRawValue !== 'COMPLETED'
      && (daysFromToday(dueDate, today) ?? 0) < 0
    return {
      id: rowId(row) ?? `task-${String(index)}`,
      planNo: plan === undefined ? '—' : fieldDisplay(planSchema, plan, 'plan_no') ?? rowId(plan) ?? '—',
      employee: plan === undefined ? '—' : personOrDash(planSchema, plan, 'employee_id', '员工'),
      title: scalarText(row.title) ?? '—',
      taskType: scalarText(row.task_type) ?? '—',
      acceptanceStandard: scalarText(row.acceptance_standard) ?? '—',
      dueDate: dueDate ?? '—',
      status: stateLabel(taskSchema, row),
      evidenceRef: scalarText(row.evidence_ref) ?? '未填写',
      overdue: isOverdue,
    }
  })
  const recoveryRows: readonly HrRecoveryRow[] = (recoveries ?? []).map((row, index) => {
    const plan = plansById.get(scalarText(row.improvement_plan_id) ?? '')
    return {
      id: rowId(row) ?? `recovery-${String(index)}`,
      recoveryNo: scalarText(row.recovery_no) ?? '—',
      employee: personOrDash(recoverySchema, row, 'employee_id', '员工'),
      planNo: plan === undefined ? '—' : fieldDisplay(planSchema, plan, 'plan_no') ?? rowId(plan) ?? '—',
      deductionPeriod: scalarText(row.deduction_period) ?? '—',
      deductionBase: moneyText(row.deduction_base_cents),
      annualCap: moneyText(row.annual_deduction_cap_cents),
      requested: moneyText(row.requested_amount_cents),
      approved: row.approved_amount_cents === undefined ? '—' : moneyText(row.approved_amount_cents),
      redline: row.redline_flag === true || row.redline_flag === 'true' ? '是'
        : row.redline_flag === false || row.redline_flag === 'false' ? '否' : '—',
      eligibility: fieldDisplay(recoverySchema, row, 'eligibility_result') ?? scalarText(row.eligibility_result) ?? '—',
      status: stateLabel(recoverySchema, row),
      paidAt: timestampText(row.paid_at) ?? '—',
    }
  })
  const issues: string[] = []
  if (plans === undefined) issues.push('改进计划数据不可用')
  if (tasks === undefined) issues.push('改进任务数据不可用')
  if (recoveries === undefined) issues.push('补救补发数据不可用')
  if (overdue !== undefined && overdue > 0) issues.push(`${String(overdue)} 条改进任务超过截止日未完成`)
  if (missingEvidence !== undefined && missingEvidence > 0) issues.push(`${String(missingEvidence)} 条改进任务未填写证据凭证`)
  if (redline !== undefined && redline > 0) issues.push(`${String(redline)} 条补救补发触及红线或认定未达成`)
  const riskNote = issues.length > 0 ? `${issues.join('；')}。`
    : (tasks?.length ?? 0) === 0 && (recoveries?.length ?? 0) === 0
      ? '暂无改进任务与补救补发记录。' : '当前可见改进任务与补救补发未发现超期未完成或红线/未达成项。'
  return {
    stats,
    tasks: taskRows,
    recoveries: recoveryRows,
    riskNote,
    note: '改进任务与补救补发按改进计划、改进任务与补救资源字段只读展示；审批、付款与通知由后台流程处理，金额以批准字段为准。',
  }
}
