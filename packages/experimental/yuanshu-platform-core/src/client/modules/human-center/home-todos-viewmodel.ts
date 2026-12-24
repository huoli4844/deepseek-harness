/** 人力首页今日待办视图模型：按 HRBP 日常处理优先级，从可见单据中聚合待办分组与代表性条目；不访问网络。 */
import {
  dateOnly, daysFromToday, fieldDisplay, rowId, scalarText, statusRaw, statusText, timestampText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema, HrTabId } from './hr-resource-model.ts'

/** 今日待办中的一条代表性记录。 */
export interface HrHomeTodoItem {
  readonly key: string
  readonly title: string
  readonly detail: string
  /** 该单据的业务编号，用于从待办直接定位到台账中的对应记录。 */
  readonly keyword: string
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
  readonly tone: 'warn' | 'neutral'
  readonly items: readonly HrHomeTodoItem[]
  readonly target: HrHomeTodoTarget
}

/** 今日待办计算输入。 */
export interface HrHomeTodoInput {
  readonly rows: Readonly<Record<string, readonly HrRecordRow[]>>
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today: string
}

const CONTRACT_DUE_DAYS = 60
const PROBATION_DUE_DAYS = 30
const CLOSED_CONTRACT_STATUSES: ReadonlySet<string> = new Set(['TERMINATED', 'EXPIRED'])
const DONE_PROBATION_STATUSES: ReadonlySet<string> = new Set(['PASSED', 'FAILED', 'EXTENDED'])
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
export function hrHomeTodoGroups({ rows, schemaMap, today }: HrHomeTodoInput): readonly HrHomeTodoGroup[] {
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
      return [{
        key: rowId(row) ?? `offboarding-${String(index)}`,
        title: employee,
        detail: joinParts([fieldDisplay(schema, row, 'offboarding_no'), statusText(schema, row) ?? '状态未知', lastText]),
        keyword: scalarText(row.offboarding_no) ?? '',
        due: last ?? '9999-12-31',
      }]
    }).sort((left, right) => left.due.localeCompare(right.due))
    if (entries.length > 0) groups.push({
      id: 'offboardings', title: '离职待处理', hint: '未关闭的离职单，按最后工作日跟进', count: entries.length,
      tone: 'warn', items: entries,
      target: { tab: 'exit', resource: 'offboardings', actionLabel: '查看离职单' },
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
      return [{
        key: rowId(row) ?? `contract-${String(index)}`,
        title: employee ?? contractNo ?? `合同 #${scalarText(row.id) ?? '—'}`,
        detail: joinParts([contractNo, statusText(schema, row) ?? '状态未知', dueText]),
        keyword: scalarText(row.contract_no) ?? '',
        due: end ?? '9999-12-31',
      }]
    }).sort((left, right) => left.due.localeCompare(right.due))
    if (items.length > 0) groups.push({
      id: 'contracts', title: '合同签署与到期', hint: '待签署、60 天内到期或已过到期日且未关闭的合同',
      count: items.length, tone: 'warn', items,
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
      return [{
        key: rowId(row) ?? `probation-${String(index)}`,
        title: employee,
        detail: joinParts([fieldDisplay(schema, row, 'review_no'), `截止 ${due}（${remainingText(remaining)}）`]),
        keyword: scalarText(row.review_no) ?? '',
        due,
      }]
    }).sort((left, right) => left.due.localeCompare(right.due))
    if (items.length > 0) groups.push({
      id: 'probation', title: '试用评估待办', hint: '30 天内到期或已超期且未完成评估的记录',
      count: items.length, tone: 'warn', items,
      target: { tab: 'employee', resource: 'probation-reviews', actionLabel: '查看试用评估' },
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
      return [{
        key: rowId(row) ?? `interview-${String(index)}`,
        title: candidate,
        detail: joinParts([fieldDisplay(schema, row, 'interview_no'), `面试时间 ${timestampText(row.scheduled_at) ?? '未填写'}`,
          statusText(schema, row) ?? '状态未知']),
        keyword: scalarText(row.interview_no) ?? '',
        at,
      }]
    }).sort((left, right) => left.at.localeCompare(right.at))
    if (items.length > 0) groups.push({
      id: 'interviews', title: '面试待跟进', hint: '状态为已安排且尚未完成的面试',
      count: items.length, tone: 'neutral', items,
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
      return [{
        key: rowId(row) ?? `offer-${String(index)}`,
        title: candidate,
        detail: joinParts([fieldDisplay(schema, row, 'offer_no'), statusText(schema, row) ?? '状态未知',
          planned === undefined ? undefined : `计划到岗 ${planned}`]),
        keyword: scalarText(row.offer_no) ?? '',
      }]
    })
    if (items.length > 0) groups.push({
      id: 'offers', title: '录用单待处理', hint: '待审批、待定薪或被退回的录用单',
      count: items.length, tone: 'warn', items,
      target: { tab: 'recruit', resource: 'offers', actionLabel: '查看录用单' },
    })
  }
  if (rows['payroll-variance-tasks'] !== undefined) {
    const schema = schemaMap['payroll-variance-tasks']
    const items = rows['payroll-variance-tasks'].flatMap((row, index): readonly HrHomeTodoItem[] => {
      const raw = statusRaw(schema, row)
      if (raw === undefined || !PENDING_VARIANCE_STATUSES.has(raw.toLowerCase())) return []
      const deadline = timestampText(row.deadline)
      return [{
        key: rowId(row) ?? `variance-${String(index)}`,
        title: fieldDisplay(schema, row, 'title') ?? fieldDisplay(schema, row, 'task_no')
          ?? `差异任务 #${scalarText(row.id) ?? '—'}`,
        detail: joinParts([fieldDisplay(schema, row, 'task_no'), statusText(schema, row) ?? '状态未知',
          deadline === undefined ? undefined : `截止 ${deadline}`]),
        keyword: scalarText(row.task_no) ?? '',
      }]
    })
    if (items.length > 0) groups.push({
      id: 'payroll-variance', title: '工资差异处理', hint: '待处理、进行中或已提交待完成的差异任务',
      count: items.length, tone: 'warn', items,
      target: { tab: 'payroll', resource: 'payroll-variance-tasks', actionLabel: '查看工资差异' },
    })
  }
  return groupOrder(groups)
}
