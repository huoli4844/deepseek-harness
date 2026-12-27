/** 员工全生命周期待办视图模型：从合同、试用评估、入职任务与员工变动单据派生 HR 关注的待跟进事项，不访问网络。 */
import {
  dateOnly, daysFromToday, fieldDisplay, referenceLabel, rowId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import { hrOwnership, type HrTodoOwnership } from './hr-ownership.ts'
import { hrTodoStale } from './home-todos-urgency.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'

/** 员工待办清单单据来源。 */
export type HrEmployeeTodoResource = 'contracts' | 'probation-reviews' | 'onboarding-tasks' | 'employee-changes'

/** 员工全生命周期待办条目。 */
export interface HrEmployeeTodoItem {
  readonly key: string
  readonly type: string
  readonly target: string
  readonly detail: string
  readonly resource: HrEmployeeTodoResource
  readonly keyword: string
  readonly actionLabel: string
  readonly tone: 'warn' | 'neutral'
  readonly ownership: HrTodoOwnership
  readonly ownerField: string | undefined
  readonly ownerLabel: string | undefined
  /** 关联员工主档标识；存在时可在员工 360 中查看。 */
  readonly employeeKey?: string | undefined
  /** 超期超过 90 天，归入历史积压而非有效待办。 */
  readonly stale: boolean
}

/** 员工待办清单展示模型。 */
export interface HrEmployeeTodoModel {
  readonly todos: readonly HrEmployeeTodoItem[]
  readonly note: string
}

/** 员工待办清单计算输入。 */
export interface HrEmployeeTodoInput {
  readonly rows: Readonly<Record<string, readonly HrRecordRow[] | undefined>>
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today: string
  /** 当前登录员工标识；入职任务按 owner_user_id 匹配个人归属。 */
  readonly currentUserId?: number | undefined
}

const CONTRACT_DUE_DAYS = 60
const PROBATION_DUE_DAYS = 30
const ONBOARDING_DUE_DAYS = 14
const CLOSED_CONTRACT_STATUSES: ReadonlySet<string> = new Set(['TERMINATED', 'EXPIRED'])
const DONE_PROBATION_STATUSES: ReadonlySet<string> = new Set(['PASSED', 'FAILED', 'EXTENDED'])
const DONE_ONBOARDING_STATUSES: ReadonlySet<string> = new Set(['COMPLETED', 'CANCELLED', 'WAIVED'])
const PENDING_CHANGE_STATUSES: ReadonlySet<string> = new Set(['PENDING', 'SOURCE_APPROVED'])
const TODO_TYPE_ORDER: Readonly<Record<string, number>> = {
  合同签署与到期: 0, 试用评估待办: 1, 入职任务待办: 2, 员工变动待审批: 3,
}

function joinParts(parts: readonly (string | undefined)[]): string {
  return parts.filter((part): part is string => part !== undefined && part !== '').join(' · ')
}

function employeeKeyOf(row: HrRecordRow): string | undefined {
  return scalarText(row.employee_id)
}

function employeeName(schema: HrResourceSchema | undefined, row: HrRecordRow, index: number): string {
  const reference = referenceLabel(row, 'employee_id')
  if (reference !== undefined) return reference
  const raw = scalarText(row.employee_id)
  if (raw !== undefined) return `员工 #${raw}`
  return fieldDisplay(schema, row, 'candidate_id') ?? `员工 #${String(index + 1)}`
}

function timingText(date: string, today: string, pastLabel: string, futureLabel: string, todayLabel: string): string {
  const remaining = daysFromToday(date, today)
  if (remaining === undefined) return date
  if (remaining < 0) return `${pastLabel} ${String(-remaining)} 天`
  if (remaining === 0) return todayLabel
  return `${String(remaining)} ${futureLabel}`
}

/**
 * 生成员工全生命周期待办清单模型。
 * @param input - 合同、试用评估、入职任务与员工变动记录、schema 映射与今天日期。
 * @returns 排序后的待办条目与无待办说明；缺失资源时不编造条目。
 */
export function hrEmployeeTodoModel({ rows, schemaMap, today, currentUserId }: HrEmployeeTodoInput): HrEmployeeTodoModel {
  const todos: HrEmployeeTodoItem[] = []
  const contracts = rows.contracts
  const contractSchema = schemaMap.contracts
  if (contracts !== undefined) for (const [index, row] of contracts.entries()) {
    const raw = statusRaw(contractSchema, row)
    if (raw === undefined || CLOSED_CONTRACT_STATUSES.has(raw)) continue
    const end = dateOnly(row.end_date)
    const remaining = end === undefined ? undefined : daysFromToday(end, today)
    const pendingSign = raw === 'PENDING_SIGN'
    const overdue = remaining !== undefined && remaining < 0
    const dueSoon = remaining !== undefined && remaining >= 0 && remaining <= CONTRACT_DUE_DAYS
    if (!pendingSign && !overdue && !dueSoon) continue
    const contractNo = fieldDisplay(contractSchema, row, 'contract_no')
    const due = end === undefined ? '未填写到期日'
      : `到期日 ${end}（${timingText(end, today, '已过期', '天后到期', '今天到期')}）`
    const ownership = hrOwnership('contracts', contractSchema, row, currentUserId)
    todos.push({
      key: `contract-${rowId(row) ?? String(index)}`, type: '合同签署与到期',
      target: employeeName(contractSchema, row, index),
      detail: joinParts([contractNo, statusText(contractSchema, row), due]),
      resource: 'contracts', keyword: scalarText(row.contract_no) ?? '', actionLabel: '查看合同',
      tone: overdue || pendingSign ? 'warn' : 'neutral',
      ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
      stale: hrTodoStale(end, today),
      ...(employeeKeyOf(row) === undefined ? {} : { employeeKey: employeeKeyOf(row) }),
    })
  }
  const probation = rows['probation-reviews']
  const probationSchema = schemaMap['probation-reviews']
  if (probation !== undefined) for (const [index, row] of probation.entries()) {
    const raw = statusRaw(probationSchema, row)
    if (raw === undefined || DONE_PROBATION_STATUSES.has(raw)) continue
    const due = dateOnly(row.due_date)
    if (due === undefined) continue
    const remaining = daysFromToday(due, today)
    if (remaining === undefined || remaining > PROBATION_DUE_DAYS) continue
    const ownership = hrOwnership('probation-reviews', probationSchema, row, currentUserId)
    todos.push({
      key: `probation-${rowId(row) ?? String(index)}`, type: '试用评估待办',
      target: employeeName(probationSchema, row, index),
      detail: joinParts([fieldDisplay(probationSchema, row, 'review_no'), statusText(probationSchema, row),
        `截止 ${due}（${timingText(due, today, '已超期', '天后到期', '今天到期')}）`]),
      resource: 'probation-reviews', keyword: scalarText(row.review_no) ?? '', actionLabel: '查看评估',
      tone: remaining < 0 ? 'warn' : 'neutral',
      ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
      stale: hrTodoStale(due, today),
      ...(employeeKeyOf(row) === undefined ? {} : { employeeKey: employeeKeyOf(row) }),
    })
  }
  const onboarding = rows['onboarding-tasks']
  const onboardingSchema = schemaMap['onboarding-tasks']
  if (onboarding !== undefined) for (const [index, row] of onboarding.entries()) {
    const raw = statusRaw(onboardingSchema, row)
    if (raw !== undefined && DONE_ONBOARDING_STATUSES.has(raw)) continue
    const due = dateOnly(row.due_date)
    if (due === undefined) continue
    const remaining = daysFromToday(due, today)
    if (remaining === undefined || remaining > ONBOARDING_DUE_DAYS) continue
    const taskNo = fieldDisplay(onboardingSchema, row, 'task_no')
    const taskName = fieldDisplay(onboardingSchema, row, 'task_name')
    const ownership = hrOwnership('onboarding-tasks', onboardingSchema, row, currentUserId)
    todos.push({
      key: `onboarding-${rowId(row) ?? String(index)}`, type: '入职任务待办',
      target: employeeName(onboardingSchema, row, index),
      detail: joinParts([taskNo, taskName, statusText(onboardingSchema, row),
        `截止 ${due}（${timingText(due, today, '已超期', '天后截止', '今天截止')}）`]),
      resource: 'onboarding-tasks', keyword: scalarText(row.task_no) ?? '', actionLabel: '查看任务',
      tone: remaining < 0 ? 'warn' : 'neutral',
      ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
      stale: hrTodoStale(due, today),
      ...(employeeKeyOf(row) === undefined ? {} : { employeeKey: employeeKeyOf(row) }),
    })
  }
  const changes = rows['employee-changes']
  const changeSchema = schemaMap['employee-changes']
  if (changes !== undefined) for (const [index, row] of changes.entries()) {
    const raw = statusRaw(changeSchema, row)
    if (raw === undefined || !PENDING_CHANGE_STATUSES.has(raw)) continue
    const effective = dateOnly(row.effective_date)
    const effectiveText = effective === undefined ? '生效日期未填写'
      : `生效日期 ${effective}（${timingText(effective, today, '已过', '天后生效', '今天生效')}）`
    const ownership = hrOwnership('employee-changes', changeSchema, row, currentUserId)
    todos.push({
      key: `change-${rowId(row) ?? String(index)}`, type: '员工变动待审批',
      target: employeeName(changeSchema, row, index),
      detail: joinParts([fieldDisplay(changeSchema, row, 'change_no'), fieldDisplay(changeSchema, row, 'change_type'),
        statusText(changeSchema, row), effectiveText]),
      resource: 'employee-changes', keyword: scalarText(row.change_no) ?? '', actionLabel: '查看变动',
      tone: 'warn',
      ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
      stale: hrTodoStale(effective, today),
      ...(employeeKeyOf(row) === undefined ? {} : { employeeKey: employeeKeyOf(row) }),
    })
  }
  todos.sort((left, right) => (TODO_TYPE_ORDER[left.type] ?? 9) - (TODO_TYPE_ORDER[right.type] ?? 9)
    || left.target.localeCompare(right.target, 'zh-CN'))
  const note = todos.length > 0 ? ''
    : contracts === undefined && probation === undefined && onboarding === undefined && changes === undefined
      ? '员工生命周期单据均不可用，待办清单暂无法生成。'
      : '当前可见员工单据未发现待跟进事项。'
  return { todos, note }
}
