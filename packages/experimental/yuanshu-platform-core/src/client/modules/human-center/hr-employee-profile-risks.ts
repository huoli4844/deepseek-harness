/** 员工 360 风险摘要：按员工聚合合同、试用、离职、入职与变动中需要跟进的事项，不访问网络。 */
import { dateOnly, daysFromToday, rowId, scalarText, statusRaw, statusText } from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'

/** 员工 360 风险项关联的处理入口。 */
export interface HrProfileRiskAction {
  readonly label: string
  readonly resource: string
  readonly keyword?: string | undefined
  readonly recordId?: string | undefined
}

/** 员工 360 的风险与待办提示。 */
export interface HrProfileRisk {
  readonly key: string
  readonly label: string
  readonly detail: string
  readonly tone: 'danger' | 'warn' | 'neutral' | 'info'
  readonly action?: HrProfileRiskAction | undefined
}

function recordAction(label: string, resource: string, keyword: string,
  recordId: string | undefined): HrProfileRiskAction {
  return {
    label,
    resource,
    ...(keyword === '' ? {} : { keyword }),
    ...(recordId === undefined ? {} : { recordId }),
  }
}

function statusOf(schema: HrResourceSchema | undefined, row: HrRecordRow): string {
  return statusText(schema, row) ?? '—'
}

/**
 * 计算选中员工的合同、试用、离职、入职与变动风险提示。
 * @param employeeKey - 员工主档标识。
 * @param rows - 各资源已读取的全部记录。
 * @param schemaMap - 人力 schema 映射，用于状态原值与中文名。
 * @param today - 今天的北京时间日期 YYYY-MM-DD。
 * @returns 按严重程度排列的风险提示。
 */
export function hrEmployeeProfileRisks(employeeKey: string, rows: Readonly<Record<string, readonly HrRecordRow[]>>,
  schemaMap: Readonly<Record<string, HrResourceSchema>>, today: string): readonly HrProfileRisk[] {
  const risks: HrProfileRisk[] = []
  const rowsFor = (resource: string): readonly HrRecordRow[] =>
    (rows[resource] ?? []).filter(row => scalarText(row.employee_id) === employeeKey)
  for (const row of schemaMap.contracts === undefined ? [] : rowsFor('contracts')) {
    const raw = statusRaw(schemaMap.contracts, row)
    if (raw === 'TERMINATED' || raw === 'EXPIRED') continue
    const end = dateOnly(row.end_date)
    const days = end === undefined ? undefined : daysFromToday(end, today)
    if (days === undefined) continue
    const action = recordAction('查看合同', 'contracts', scalarText(row.contract_no) ?? '', rowId(row))
    if (days < 0) risks.push({ key: `contract-${String(risks.length)}`, label: '合同', tone: 'danger',
      detail: `劳动合同已过期 ${String(-days)} 天（到期日 ${end}）`, action })
    else if (days <= 60) risks.push({ key: `contract-${String(risks.length)}`, label: '合同', tone: 'warn',
      detail: `劳动合同将在 ${String(days)} 天后到期（${end}）`, action })
  }
  for (const row of schemaMap['probation-reviews'] === undefined ? [] : rowsFor('probation-reviews')) {
    const raw = statusRaw(schemaMap['probation-reviews'], row)
    if (raw === 'PASSED' || raw === 'FAILED' || raw === 'EXTENDED' || raw === 'CLOSED') continue
    const due = dateOnly(row.due_date)
    const days = due === undefined ? undefined : daysFromToday(due, today)
    if (days === undefined) continue
    const action = recordAction('查看试用评估', 'probation-reviews', scalarText(row.review_no) ?? '', rowId(row))
    if (days < 0) risks.push({ key: `probation-${due}`, label: '试用', tone: 'warn',
      detail: `试用评估已超期 ${String(-days)} 天（截止 ${due}）`, action })
    else if (days <= 30) risks.push({ key: `probation-${due}`, label: '试用', tone: 'warn',
      detail: `试用评估将在 ${String(days)} 天后截止（${due}）`, action })
  }
  for (const row of schemaMap.offboardings === undefined ? [] : rowsFor('offboardings')) {
    const raw = statusRaw(schemaMap.offboardings, row)
    if (raw === 'CLOSED') continue
    const last = dateOnly(row.last_work_date)
    risks.push({ key: `offboarding-${rowId(row) ?? String(risks.length)}`, label: '离职', tone: 'warn',
      detail: `离职办理中：${statusOf(schemaMap.offboardings, row)}${last === undefined ? '' : `，最后工作日 ${last}`}`,
      action: recordAction('查看离职单', 'offboardings', scalarText(row.offboarding_no) ?? '', rowId(row)) })
  }
  const openOnboarding = schemaMap['onboarding-tasks'] === undefined ? 0
    : rowsFor('onboarding-tasks').filter((row) => {
      const raw = statusRaw(schemaMap['onboarding-tasks'], row)
      return raw !== 'COMPLETED' && raw !== 'WAIVED' && raw !== 'CANCELLED'
    }).length
  if (openOnboarding > 0) risks.push({ key: 'onboarding', label: '入职', tone: 'warn',
    detail: `有 ${String(openOnboarding)} 项入职任务未完成`,
    action: { label: '查看入职任务', resource: 'onboarding-tasks' } })
  const pendingChanges = schemaMap['employee-changes'] === undefined ? 0
    : rowsFor('employee-changes').filter((row) => {
      const raw = statusRaw(schemaMap['employee-changes'], row)
      return raw !== 'APPROVED' && raw !== 'EFFECTIVE' && raw !== 'COMPLETED' && raw !== 'CLOSED'
        && raw !== 'REJECTED' && raw !== 'CANCELLED'
    }).length
  if (pendingChanges > 0) risks.push({ key: 'changes', label: '变动', tone: 'warn',
    detail: `有 ${String(pendingChanges)} 项员工变动待跟进`,
    action: { label: '查看员工变动', resource: 'employee-changes' } })
  return risks
}
