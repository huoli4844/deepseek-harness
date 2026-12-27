/** 离职工作台视图模型：从生命周期概览与离职单、交接任务、离职后跟踪单据派生 KPI 与待办，不访问网络。 */
import {
  dateOnly, daysFromToday, fieldDisplay, rowId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import { hrOwnership, type HrTodoOwnership } from './hr-ownership.ts'
import { hrTodoStale } from './home-todos-urgency.ts'
import type { HumanBoard } from './model.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'

/** 离职工作台关键指标。 */
export interface HrExitKpi {
  readonly id: string
  readonly label: string
  readonly value: string | undefined
  readonly detail: string
  readonly tone: 'primary' | 'info' | 'warn' | 'success'
}

/** 未关闭离职单的一条待办。 */
export interface HrExitOffboardingItem {
  readonly key: string
  readonly title: string
  readonly offboardingNo: string
  readonly statusLabel: string
  readonly lastWorkDate: string | undefined
  readonly timing: string
  readonly overdue: boolean
  readonly keyword: string
  /** 关联员工主档标识；存在时可在员工 360 中查看。 */
  readonly employeeKey?: string | undefined
  /** 超期超过 90 天，归入历史积压而非有效待办。 */
  readonly stale: boolean
}

/** 未完成交接任务的一条待办。 */
export interface HrExitTaskItem {
  readonly key: string
  readonly taskNo: string
  readonly taskLabel: string
  readonly offboarding: string
  readonly owner: string
  readonly dueDate: string | undefined
  readonly timing: string
  readonly overdue: boolean
  readonly statusLabel: string
  readonly keyword: string
  readonly ownership: HrTodoOwnership
  readonly ownerField: string | undefined
  readonly ownerLabel: string | undefined
  /** 超期超过 90 天，归入历史积压而非有效待办。 */
  readonly stale: boolean
}

/** 离职工作台展示模型。 */
export interface HrExitWorkbenchModel {
  readonly kpis: readonly HrExitKpi[]
  readonly offboardings: readonly HrExitOffboardingItem[]
  readonly tasks: readonly HrExitTaskItem[]
}

/** 离职工作台计算输入。 */
export interface HrExitWorkbenchInput {
  readonly board: HumanBoard
  readonly rows: Readonly<Record<string, readonly HrRecordRow[] | undefined>>
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today: string
  /** 当前登录员工标识；离职交接任务按 owner_user_id 匹配个人归属。 */
  readonly currentUserId?: number | undefined
}

const DONE_TASK_STATUSES: ReadonlySet<string> = new Set(['COMPLETED', 'WAIVED'])
const CLOSED_OFFBOARDING_STATUS = 'CLOSED'
const ACTIVE_POST_EMPLOYMENT_STATUS = 'ACTIVE'

function cardValue(board: HumanBoard, label: string): string | undefined {
  return board.cards.find(card => card.label === label)?.value
}

function timingOf(date: string | undefined, today: string, emptyText: string): { readonly timing: string; readonly overdue: boolean } {
  if (date === undefined) return { timing: emptyText, overdue: false }
  const remaining = daysFromToday(date, today)
  if (remaining === undefined) return { timing: date, overdue: false }
  if (remaining < 0) return { timing: `已过 ${String(-remaining)} 天`, overdue: true }
  if (remaining === 0) return { timing: '今天', overdue: false }
  return { timing: `${String(remaining)} 天后`, overdue: false }
}

function offboardingItems(rows: readonly HrRecordRow[] | undefined,
  schema: HrResourceSchema | undefined, today: string): readonly HrExitOffboardingItem[] {
  if (rows === undefined) return []
  const entries: (HrExitOffboardingItem & { readonly due: string })[] = []
  for (const [index, row] of rows.entries()) {
    if (statusRaw(schema, row) === CLOSED_OFFBOARDING_STATUS) continue
    const lastWorkDate = dateOnly(row.last_work_date)
    const timing = timingOf(lastWorkDate, today, '最后工作日未填写')
    const employeeKey = scalarText(row.employee_id)
    entries.push({
      key: rowId(row) ?? `offboarding-${String(index)}`,
      title: fieldDisplay(schema, row, 'employee_id') ?? `员工 #${employeeKey ?? '—'}`,
      offboardingNo: fieldDisplay(schema, row, 'offboarding_no') ?? `#${rowId(row) ?? '—'}`,
      statusLabel: statusText(schema, row) ?? '状态未知',
      lastWorkDate,
      timing: timing.timing,
      overdue: timing.overdue,
      keyword: scalarText(row.offboarding_no) ?? '',
      stale: hrTodoStale(lastWorkDate, today),
      ...(employeeKey === undefined ? {} : { employeeKey }),
      due: lastWorkDate ?? '9999-12-31',
    })
  }
  return entries.sort((left, right) => left.due.localeCompare(right.due))
}

function taskItems(rows: readonly HrRecordRow[] | undefined,
  schema: HrResourceSchema | undefined, today: string, currentUserId: number | undefined): readonly HrExitTaskItem[] {
  if (rows === undefined) return []
  const entries: (HrExitTaskItem & { readonly due: string })[] = []
  for (const [index, row] of rows.entries()) {
    const raw = statusRaw(schema, row)
    if (raw !== undefined && DONE_TASK_STATUSES.has(raw)) continue
    const dueDate = dateOnly(row.due_date)
    const timing = timingOf(dueDate, today, '截止日期未填写')
    const ownership = hrOwnership('offboarding-tasks', schema, row, currentUserId)
    entries.push({
      key: rowId(row) ?? `task-${String(index)}`,
      taskNo: fieldDisplay(schema, row, 'task_no') ?? `#${rowId(row) ?? '—'}`,
      taskLabel: fieldDisplay(schema, row, 'task_type') ?? '交接任务',
      offboarding: fieldDisplay(schema, row, 'offboarding_id') ?? '—',
      owner: fieldDisplay(schema, row, 'owner_user_id') ?? '未指定',
      dueDate,
      timing: timing.timing,
      overdue: timing.overdue,
      statusLabel: statusText(schema, row) ?? '状态未知',
      keyword: scalarText(row.task_no) ?? '',
      ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
      stale: hrTodoStale(dueDate, today),
      due: dueDate ?? '9999-12-31',
    })
  }
  return entries.sort((left, right) => left.due.localeCompare(right.due))
}

function countText(value: number | undefined): string | undefined {
  return value === undefined ? undefined : value.toLocaleString('zh-CN')
}

/**
 * 生成离职工作台展示模型。
 * @param input - 生命周期看板、离职单/交接任务/离职后跟踪记录、schema 映射与今天日期。
 * @returns KPI、未关闭离职单待办与未完成交接任务待办；缺失资源保留未定义状态。
 */
export function hrExitWorkbench({ board, rows, schemaMap, today, currentUserId }: HrExitWorkbenchInput): HrExitWorkbenchModel {
  const offboardingRows = rows.offboardings
  const taskRows = rows['offboarding-tasks']
  const postRows = rows['post-employment']
  const openOffboardings = offboardingRows === undefined ? undefined
    : offboardingRows.filter(row => statusRaw(schemaMap.offboardings, row) !== CLOSED_OFFBOARDING_STATUS).length
  const openTasks = taskRows === undefined ? undefined
    : taskRows.filter((row) => {
      const raw = statusRaw(schemaMap['offboarding-tasks'], row)
      return raw === undefined || !DONE_TASK_STATUSES.has(raw)
    }).length
  const activePost = postRows === undefined ? undefined
    : postRows.filter(row => statusRaw(schemaMap['post-employment'], row) === ACTIVE_POST_EMPLOYMENT_STATUS).length
  const kpis: readonly HrExitKpi[] = [
    { id: 'resigning', label: '离职办理中', value: cardValue(board, '离职办理中'),
      detail: '当前处于离职办理阶段的员工 · 来源：员工生命周期概览', tone: 'warn' },
    { id: 'departures', label: '本月离职', value: cardValue(board, '本月离职'),
      detail: '本月生命周期口径离职人数 · 来源：员工生命周期概览', tone: 'warn' },
    { id: 'open-offboardings', label: '未关闭离职单', value: countText(openOffboardings),
      detail: '状态不是已关闭的离职单 · 来源：离职单', tone: 'primary' },
    { id: 'open-tasks', label: '待完成交接任务', value: countText(openTasks),
      detail: '状态不是已完成或已豁免的交接任务 · 来源：离职交接', tone: 'primary' },
    { id: 'active-post', label: '离职后跟踪中', value: countText(activePost),
      detail: '状态为跟踪中的离职后事项 · 来源：离职后跟踪', tone: 'info' },
  ]
  return {
    kpis,
    offboardings: offboardingItems(offboardingRows, schemaMap.offboardings, today),
    tasks: taskItems(taskRows, schemaMap['offboarding-tasks'], today, currentUserId),
  }
}
