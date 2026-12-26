/** 人力首页今日待办视图模型：按 HRBP 日常处理优先级，从可见单据中聚合待办分组与代表性条目；不访问网络。 */
import {
  dateOnly, daysFromToday, fieldDisplay, rowId, scalarText, statusRaw, statusText, timestampText,
} from './hr-derived-utils.ts'
import { hrOwnership, type HrTodoOwnership } from './hr-ownership.ts'
import type { HrRecordRow, HrResourceSchema, HrTabId } from './hr-resource-model.ts'

export type { HrTodoOwnership } from './hr-ownership.ts'

/** 今日待办中的一条代表性记录。 */
export interface HrHomeTodoItem {
  readonly key: string
  readonly title: string
  readonly detail: string
  /** 该单据的业务编号，用于从待办直接定位到台账中的对应记录。 */
  readonly keyword: string
  /** 时限已过且单据未关闭；展示层据此标记超期。 */
  readonly overdue: boolean
  readonly ownership: HrTodoOwnership
  /** 后台 schema 声明的归属字段中文名；无归属字段时为 undefined。 */
  readonly ownerField: string | undefined
  /** 归属字段展示值（人员姓名或账号）；未填写时为 undefined。 */
  readonly ownerLabel: string | undefined
}

/** 待办分组跳转目标：对应业务域与单据台账资源。 */
export interface HrHomeTodoTarget {
  readonly tab: HrTabId
  readonly resource: string
  readonly actionLabel: string
}

/** 一个今日待办分组。 */
export interface HrHomeTodoGroup {
  readonly id: string
  readonly title: string
  readonly hint: string
  readonly count: number
  /** 组内已超期条目数，用于工作台头部汇总与超期提示。 */
  readonly overdueCount: number
  readonly tone: 'warn' | 'neutral'
  readonly items: readonly HrHomeTodoItem[]
  readonly target: HrHomeTodoTarget
}

/** 首页单据队列的加载状态。 */
export type HrHomeTodoStatus = 'loading' | 'ready' | 'failure'

/** 首页单据队列的读取结果；页面渲染由展示层据此决定占位与节点日历状态。 */
export interface HrHomeTodoRowsState {
  readonly rows: Readonly<Record<string, readonly HrRecordRow[]>>
  readonly statuses: Readonly<Record<string, HrHomeTodoStatus>>
  readonly today: string
  readonly expanded: boolean
  readonly onToggleExpand: () => void
  readonly onRetry: () => void
}

/** 今日待办计算输入。 */
export interface HrHomeTodoInput {
  readonly rows: Readonly<Record<string, readonly HrRecordRow[]>>
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today: string
  /** 当前登录员工标识；未就绪时不匹配个人归属，全部按岗位公共待办展示。 */
  readonly currentUserId?: number | undefined
}

/** 今日待办按当前员工归属拆分后的结果。 */
export interface HrHomeTodoOwnershipSplit {
  readonly mine: readonly HrHomeTodoGroup[]
  readonly public: readonly HrHomeTodoGroup[]
}

/** 待办表格中的一行及其所属分组。 */
export interface HrHomeTodoVisibleRow {
  readonly group: HrHomeTodoGroup
  readonly item: HrHomeTodoItem
}

/** 折叠时当前分类展示的代表性待办行数上限。 */
export const HR_HOME_TODO_PREVIEW_ROWS = 4

function groupSubset(
  groups: readonly HrHomeTodoGroup[],
  keep: (ownership: HrHomeTodoItem['ownership']) => boolean,
): readonly HrHomeTodoGroup[] {
  return groups.flatMap((group) => {
    const items = group.items.filter(item => keep(item.ownership))
    if (items.length === 0) return []
    return [{
      ...group, items, count: items.length, overdueCount: items.filter(item => item.overdue).length,
    }]
  })
}

/**
 * 按当前员工归属把待办分组拆成“我的待办”与“岗位公共待办”。
 * @param groups - 待办分组，条目标记为 mine、other 或 public。
 * @returns 个人待办分组与非个人待办分组。
 */
export function hrHomeTodoOwnershipGroups(groups: readonly HrHomeTodoGroup[]): HrHomeTodoOwnershipSplit {
  return {
    mine: groupSubset(groups, ownership => ownership === 'mine'),
    public: groupSubset(groups, ownership => ownership !== 'mine'),
  }
}

/**
 * 展开或折叠时列出可展示的待办行。
 * @param groups - 单个分类下的待办分组。
 * @param expanded - 是否展示全量条目。
 * @returns 按分组顺序排列的待办行。
 */
export function hrHomeTodoVisibleRows(
  groups: readonly HrHomeTodoGroup[],
  expanded: boolean,
): readonly HrHomeTodoVisibleRow[] {
  const rows = groups.flatMap(group => group.items.map(item => ({ group, item })))
  return expanded ? rows : rows.slice(0, HR_HOME_TODO_PREVIEW_ROWS)
}

const CONTRACT_DUE_DAYS = 60
const PROBATION_DUE_DAYS = 30
const ONBOARDING_DUE_DAYS = 14
const CLOSED_CONTRACT_STATUSES: ReadonlySet<string> = new Set(['TERMINATED', 'EXPIRED'])
const DONE_PROBATION_STATUSES: ReadonlySet<string> = new Set(['PASSED', 'FAILED', 'EXTENDED'])
const DONE_TASK_STATUSES: ReadonlySet<string> = new Set(['COMPLETED', 'WAIVED'])
const DONE_ONBOARDING_STATUSES: ReadonlySet<string> = new Set(['COMPLETED', 'CANCELLED', 'WAIVED'])
const PENDING_OFFER_STATUSES: ReadonlySet<string> = new Set(['PENDING_APPROVAL', 'COMPENSATION_PENDING', 'RETURNED'])
const PENDING_VARIANCE_STATUSES: ReadonlySet<string> = new Set(['pending', 'assigned', 'in_progress', 'submitted'])

function remainingText(remaining: number, kind: 'due' | 'expired' = 'due'): string {
  if (remaining < 0) return kind === 'expired' ? `已过期 ${String(-remaining)} 天` : `已超期 ${String(-remaining)} 天`
  if (remaining === 0) return '今天到期'
  return `${String(remaining)} 天后到期`
}

function joinParts(parts: readonly (string | undefined)[]): string {
  return parts.filter((part): part is string => part !== undefined && part !== '').join(' · ')
}

function groupOrder(groups: readonly HrHomeTodoGroup[]): readonly HrHomeTodoGroup[] {
  return groups
}

/**
 * 从已读取的资源记录生成今日待办分组；只保留数量大于 0 的分组，每组附带最多三条代表性记录。
 * @param input - 各资源记录、schema 映射与今天日期。
 * @returns 按离职、合同、试用、面试、录用、工资差异排序的待办分组。
 */
export function hrHomeTodoGroups({ rows, schemaMap, today, currentUserId }: HrHomeTodoInput): readonly HrHomeTodoGroup[] {
  const groups: HrHomeTodoGroup[] = []
  if (rows.offboardings !== undefined) {
    const schema = schemaMap.offboardings
    const entries = rows.offboardings.flatMap((row, index): readonly (HrHomeTodoItem & { due: string })[] => {
      const raw = statusRaw(schema, row)
      if (raw === undefined || raw === 'CLOSED') return []
      const last = dateOnly(row.last_work_date)
      const remaining = last === undefined ? undefined : daysFromToday(last, today)
      const employee = fieldDisplay(schema, row, 'employee_id') ?? `员工 #${scalarText(row.employee_id) ?? '—'}`
      const lastText = last === undefined ? '最后工作日未填写'
        : remaining !== undefined && remaining < 0 ? `最后工作日 ${last}（已过 ${String(-remaining)} 天）` : `最后工作日 ${last}`
      const ownership = hrOwnership('offboardings', schema, row, currentUserId)
      return [{
        key: rowId(row) ?? `offboarding-${String(index)}`,
        title: employee,
        detail: joinParts([fieldDisplay(schema, row, 'offboarding_no'), statusText(schema, row) ?? '状态未知', lastText]),
        keyword: scalarText(row.offboarding_no) ?? '',
        overdue: remaining !== undefined && remaining < 0,
        ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
        due: last ?? '9999-12-31',
      }]
    }).sort((left, right) => left.due.localeCompare(right.due))
    if (entries.length > 0) groups.push({
      id: 'offboardings', title: '离职待处理', hint: '未关闭的离职单，按最后工作日跟进', count: entries.length,
      overdueCount: entries.filter(item => item.overdue).length, tone: 'warn', items: entries,
      target: { tab: 'exit', resource: 'offboardings', actionLabel: '查看离职单' },
    })
  }
  if (rows['offboarding-tasks'] !== undefined) {
    const schema = schemaMap['offboarding-tasks']
    const items = rows['offboarding-tasks'].flatMap((row, index): readonly (HrHomeTodoItem & { due: string })[] => {
      const raw = statusRaw(schema, row)
      if (raw !== undefined && DONE_TASK_STATUSES.has(raw)) return []
      const due = dateOnly(row.due_date)
      const remaining = due === undefined ? undefined : daysFromToday(due, today)
      const taskNo = fieldDisplay(schema, row, 'task_no')
      const ownership = hrOwnership('offboarding-tasks', schema, row, currentUserId)
      const timing = due === undefined ? '截止日期未填写'
        : remaining !== undefined && remaining < 0 ? `截止 ${due}（已过 ${String(-remaining)} 天）` : `截止 ${due}`
      return [{
        key: rowId(row) ?? `offboarding-task-${String(index)}`,
        title: fieldDisplay(schema, row, 'offboarding_id') ?? fieldDisplay(schema, row, 'employee_id')
          ?? fieldDisplay(schema, row, 'task_type') ?? taskNo ?? `交接任务 #${scalarText(row.id) ?? '—'}`,
        detail: joinParts([taskNo, fieldDisplay(schema, row, 'task_type'), statusText(schema, row) ?? '状态未知', timing]),
        keyword: scalarText(row.task_no) ?? '',
        overdue: remaining !== undefined && remaining < 0,
        ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
        due: due ?? '9999-12-31',
      }]
    }).sort((left, right) => left.due.localeCompare(right.due))
    if (items.length > 0) groups.push({
      id: 'offboarding-tasks', title: '离职交接待办', hint: '未完成或未豁免的离职交接任务，按负责人归属与截止日跟进',
      count: items.length, overdueCount: items.filter(item => item.overdue).length, tone: 'warn', items,
      target: { tab: 'exit', resource: 'offboarding-tasks', actionLabel: '查看交接任务' },
    })
  }
  if (rows.contracts !== undefined) {
    const schema = schemaMap.contracts
    const items = rows.contracts.flatMap((row, index): readonly (HrHomeTodoItem & { due: string })[] => {
      const raw = statusRaw(schema, row)
      if (raw === undefined || CLOSED_CONTRACT_STATUSES.has(raw)) return []
      const end = dateOnly(row.end_date)
      const remaining = end === undefined ? undefined : daysFromToday(end, today)
      const pendingSign = raw === 'PENDING_SIGN'
      const overdue = remaining !== undefined && remaining < 0
      const dueSoon = remaining !== undefined && remaining >= 0 && remaining <= CONTRACT_DUE_DAYS
      if (!pendingSign && !overdue && !dueSoon) return []
      const employee = fieldDisplay(schema, row, 'employee_id')
      const contractNo = fieldDisplay(schema, row, 'contract_no')
      const dueText = end === undefined ? '未填写到期日'
        : remaining === undefined ? `到期日 ${end}` : `到期日 ${end}（${remainingText(remaining, 'expired')}）`
      const ownership = hrOwnership('contracts', schema, row, currentUserId)
      return [{
        key: rowId(row) ?? `contract-${String(index)}`,
        title: employee ?? contractNo ?? `合同 #${scalarText(row.id) ?? '—'}`,
        detail: joinParts([contractNo, statusText(schema, row) ?? '状态未知', dueText]),
        keyword: scalarText(row.contract_no) ?? '',
        overdue: overdue,
        ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
        due: end ?? '9999-12-31',
      }]
    }).sort((left, right) => left.due.localeCompare(right.due))
    if (items.length > 0) groups.push({
      id: 'contracts', title: '合同签署与到期', hint: '待签署、60 天内到期或已过到期日且未关闭的合同',
      count: items.length, overdueCount: items.filter(item => item.overdue).length, tone: 'warn', items,
      target: { tab: 'employee', resource: 'contracts', actionLabel: '查看劳动合同' },
    })
  }
  if (rows['probation-reviews'] !== undefined) {
    const schema = schemaMap['probation-reviews']
    const items = rows['probation-reviews'].flatMap((row, index): readonly (HrHomeTodoItem & { due: string })[] => {
      const raw = statusRaw(schema, row)
      if (raw === undefined || DONE_PROBATION_STATUSES.has(raw)) return []
      const due = dateOnly(row.due_date)
      if (due === undefined) return []
      const remaining = daysFromToday(due, today)
      if (remaining === undefined || remaining > PROBATION_DUE_DAYS) return []
      const employee = fieldDisplay(schema, row, 'employee_id') ?? `员工 #${scalarText(row.employee_id) ?? '—'}`
      const ownership = hrOwnership('probation-reviews', schema, row, currentUserId)
      return [{
        key: rowId(row) ?? `probation-${String(index)}`,
        title: employee,
        detail: joinParts([fieldDisplay(schema, row, 'review_no'), `截止 ${due}（${remainingText(remaining)}）`]),
        keyword: scalarText(row.review_no) ?? '',
        overdue: remaining < 0,
        ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
        due,
      }]
    }).sort((left, right) => left.due.localeCompare(right.due))
    if (items.length > 0) groups.push({
      id: 'probation', title: '试用评估待办', hint: '30 天内到期或已超期且未完成评估的记录',
      count: items.length, overdueCount: items.filter(item => item.overdue).length, tone: 'warn', items,
      target: { tab: 'employee', resource: 'probation-reviews', actionLabel: '查看试用评估' },
    })
  }
  if (rows['onboarding-tasks'] !== undefined) {
    const schema = schemaMap['onboarding-tasks']
    const items = rows['onboarding-tasks'].flatMap((row, index): readonly (HrHomeTodoItem & { due: string })[] => {
      const raw = statusRaw(schema, row)
      if (raw !== undefined && DONE_ONBOARDING_STATUSES.has(raw)) return []
      const due = dateOnly(row.due_date)
      if (due === undefined) return []
      const remaining = daysFromToday(due, today)
      if (remaining === undefined || remaining > ONBOARDING_DUE_DAYS) return []
      const taskNo = fieldDisplay(schema, row, 'task_no')
      const taskName = fieldDisplay(schema, row, 'task_name')
      const ownership = hrOwnership('onboarding-tasks', schema, row, currentUserId)
      const remainingText = remaining < 0 ? `已超期 ${String(-remaining)} 天`
        : remaining === 0 ? '今天截止' : `${String(remaining)} 天后截止`
      return [{
        key: rowId(row) ?? `onboarding-task-${String(index)}`,
        title: fieldDisplay(schema, row, 'candidate_id') ?? fieldDisplay(schema, row, 'employee_id')
          ?? taskName ?? taskNo ?? `入职任务 #${scalarText(row.id) ?? '—'}`,
        detail: joinParts([taskNo, taskName, statusText(schema, row) ?? '状态未知', `截止 ${due}（${remainingText}）`]),
        keyword: scalarText(row.task_no) ?? '',
        overdue: remaining < 0,
        ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
        due,
      }]
    }).sort((left, right) => left.due.localeCompare(right.due))
    if (items.length > 0) groups.push({
      id: 'onboarding-tasks', title: '入职任务待办', hint: '14 天内到期或已超期且未完成的入职任务',
      count: items.length, overdueCount: items.filter(item => item.overdue).length, tone: 'neutral', items,
      target: { tab: 'employee', resource: 'onboarding-tasks', actionLabel: '查看入职任务' },
    })
  }
  if (rows.interviews !== undefined) {
    const schema = schemaMap.interviews
    const items = rows.interviews.flatMap((row, index): readonly (HrHomeTodoItem & { at: string })[] => {
      const raw = statusRaw(schema, row)
      if (raw !== 'SCHEDULED') return []
      const at = scalarText(row.scheduled_at) ?? ''
      const candidate = fieldDisplay(schema, row, 'application_id') ?? fieldDisplay(schema, row, 'interview_no')
        ?? `面试 #${scalarText(row.id) ?? '—'}`
      const ownership = hrOwnership('interviews', schema, row, currentUserId)
      return [{
        key: rowId(row) ?? `interview-${String(index)}`,
        title: candidate,
        detail: joinParts([fieldDisplay(schema, row, 'interview_no'), `面试时间 ${timestampText(row.scheduled_at) ?? '未填写'}`,
          statusText(schema, row) ?? '状态未知']),
        keyword: scalarText(row.interview_no) ?? '',
        overdue: dateOnly(row.scheduled_at) !== undefined && (dateOnly(row.scheduled_at) ?? '') < today,
        ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
        at,
      }]
    }).sort((left, right) => left.at.localeCompare(right.at))
    if (items.length > 0) groups.push({
      id: 'interviews', title: '面试待跟进', hint: '状态为已安排且尚未完成的面试',
      count: items.length, overdueCount: items.filter(item => item.overdue).length, tone: 'neutral', items,
      target: { tab: 'recruit', resource: 'interviews', actionLabel: '查看面试安排' },
    })
  }
  if (rows.offers !== undefined) {
    const schema = schemaMap.offers
    const items = rows.offers.flatMap((row, index): readonly HrHomeTodoItem[] => {
      const raw = statusRaw(schema, row)
      if (raw === undefined || !PENDING_OFFER_STATUSES.has(raw)) return []
      const candidate = fieldDisplay(schema, row, 'candidate_id') ?? fieldDisplay(schema, row, 'offer_no')
        ?? `录用单 #${scalarText(row.id) ?? '—'}`
      const planned = dateOnly(row.planned_start_date)
      const ownership = hrOwnership('offers', schema, row, currentUserId)
      return [{
        key: rowId(row) ?? `offer-${String(index)}`,
        title: candidate,
        detail: joinParts([fieldDisplay(schema, row, 'offer_no'), statusText(schema, row) ?? '状态未知',
          planned === undefined ? undefined : `计划到岗 ${planned}`]),
        keyword: scalarText(row.offer_no) ?? '',
        overdue: planned !== undefined && planned < today,
        ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
      }]
    })
    if (items.length > 0) groups.push({
      id: 'offers', title: '录用单待处理', hint: '待审批、待定薪或被退回的录用单',
      count: items.length, overdueCount: items.filter(item => item.overdue).length, tone: 'warn', items,
      target: { tab: 'recruit', resource: 'offers', actionLabel: '查看录用单' },
    })
  }
  if (rows['payroll-variance-tasks'] !== undefined) {
    const schema = schemaMap['payroll-variance-tasks']
    const items = rows['payroll-variance-tasks'].flatMap((row, index): readonly HrHomeTodoItem[] => {
      const raw = statusRaw(schema, row)
      if (raw === undefined || !PENDING_VARIANCE_STATUSES.has(raw.toLowerCase())) return []
      const deadline = timestampText(row.deadline)
      const deadlineDate = dateOnly(row.deadline)
      const ownership = hrOwnership('payroll-variance-tasks', schema, row, currentUserId)
      return [{
        key: rowId(row) ?? `variance-${String(index)}`,
        title: fieldDisplay(schema, row, 'title') ?? fieldDisplay(schema, row, 'task_no')
          ?? `差异任务 #${scalarText(row.id) ?? '—'}`,
        detail: joinParts([fieldDisplay(schema, row, 'task_no'), statusText(schema, row) ?? '状态未知',
          deadline === undefined ? undefined : `截止 ${deadline}`]),
        keyword: scalarText(row.task_no) ?? '',
        overdue: deadlineDate !== undefined && deadlineDate < today,
        ownership: ownership.ownership, ownerField: ownership.ownerField, ownerLabel: ownership.ownerLabel,
      }]
    })
    if (items.length > 0) groups.push({
      id: 'payroll-variance', title: '工资差异处理', hint: '待处理、进行中或已提交待完成的差异任务',
      count: items.length, overdueCount: items.filter(item => item.overdue).length, tone: 'warn', items,
      target: { tab: 'payroll', resource: 'payroll-variance-tasks', actionLabel: '查看工资差异' },
    })
  }
  return groupOrder(groups)
}
