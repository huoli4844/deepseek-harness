/** 人力工作台节点日历视图模型：从合同、试用、入职、面试、录用与离职单据的日期字段生成未来 30 天节点，不访问网络。 */
import {
  dateOnly, fieldDisplay, rowId, scalarText, statusRaw, statusText, timestampText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema, HrTabId } from './hr-resource-model.ts'

/** 节点日历事件类型。 */

export type HrNodeCalendarKind = 'contract' | 'probation' | 'offboarding' | 'onboarding' | 'interview' | 'offer'

/** 节点日历可选未来范围（天）。 */
export const NODE_CALENDAR_HORIZONS = [30, 60, 90] as const

/** 节点日历未来范围类型。 */
export type HrNodeCalendarHorizon = (typeof NODE_CALENDAR_HORIZONS)[number]

/** 一个未来 30 天内的关键节点。 */
export interface HrNodeCalendarEvent {
  readonly key: string
  readonly date: string
  readonly kind: HrNodeCalendarKind
  readonly kindLabel: string
  readonly title: string
  readonly detail: string
  readonly keyword: string
  readonly tab: HrTabId
  readonly resource: string
}

/** 日历网格中的一天及其节点。 */
export interface HrNodeCalendarDay {
  readonly date: string
  readonly day: number
  readonly inMonth: boolean
  readonly isToday: boolean
  readonly inHorizon: boolean
  readonly events: readonly HrNodeCalendarEvent[]
}

/** 节点日历完整展示模型。 */
export interface HrNodeCalendarModel {
  readonly today: string
  readonly endDate: string
  readonly rangeLabel: string
  readonly weekdays: readonly string[]
  readonly weeks: readonly (readonly HrNodeCalendarDay[])[]
  readonly events: readonly HrNodeCalendarEvent[]
  readonly total: number
}

/** 节点日历网格的星期表头。 */
export const NODE_CALENDAR_WEEKDAYS: readonly string[] = ['一', '二', '三', '四', '五', '六', '日']

const KIND_LABELS: Readonly<Record<HrNodeCalendarKind, string>> = {
  contract: '合同到期',
  probation: '试用评估',
  offboarding: '最后工作日',
  onboarding: '入职任务',
  interview: '面试安排',
  offer: '计划到岗',
}

const KIND_ORDER: Readonly<Record<HrNodeCalendarKind, number>> = {
  contract: 0, probation: 1, offboarding: 2, onboarding: 3, interview: 4, offer: 5,
}

/** 节点类型筛选项展示顺序与标签。 */
export const NODE_CALENDAR_KIND_OPTIONS: readonly { readonly kind: HrNodeCalendarKind; readonly label: string }[] = [
  { kind: 'contract', label: KIND_LABELS.contract },
  { kind: 'probation', label: KIND_LABELS.probation },
  { kind: 'onboarding', label: KIND_LABELS.onboarding },
  { kind: 'interview', label: KIND_LABELS.interview },
  { kind: 'offer', label: KIND_LABELS.offer },
  { kind: 'offboarding', label: KIND_LABELS.offboarding },
]

const CLOSED_CONTRACT_STATUSES: ReadonlySet<string> = new Set(['TERMINATED', 'EXPIRED'])
const DONE_PROBATION_STATUSES: ReadonlySet<string> = new Set(['PASSED', 'FAILED', 'EXTENDED'])
const DONE_ONBOARDING_STATUSES: ReadonlySet<string> = new Set(['COMPLETED', 'CANCELLED', 'WAIVED'])
const CLOSED_OFFER_STATUSES: ReadonlySet<string> = new Set(['DECLINED', 'WITHDRAWN', 'CLOSED', 'ONBOARDED'])
const CLOSED_OFFBOARDING_STATUSES: ReadonlySet<string> = new Set(['CLOSED'])

const DAY_MS = 86_400_000
const DEFAULT_HORIZON_DAYS = 30

function addDays(date: string, days: number): string | undefined {
  const parsed = Date.parse(`${date}T00:00:00Z`)
  if (!Number.isFinite(parsed)) return undefined
  return new Date(parsed + days * DAY_MS).toISOString().slice(0, 10)
}

function joinParts(parts: readonly (string | undefined)[]): string {
  return parts.filter((part): part is string => part !== undefined && part !== '').join(' · ')
}

interface EventCandidate {
  readonly row: HrRecordRow
  readonly index: number
  readonly date: string | undefined
  readonly kind: HrNodeCalendarKind
  readonly title: string | undefined
  readonly detail: readonly (string | undefined)[]
  readonly keyword: string | undefined
  readonly tab: HrTabId
  readonly resource: string
  readonly closed: boolean
}

function buildEvent(candidate: EventCandidate): HrNodeCalendarEvent | undefined {
  if (candidate.closed || candidate.date === undefined) return undefined
  return {
    key: `${candidate.kind}-${rowId(candidate.row) ?? String(candidate.index)}`,
    date: candidate.date,
    kind: candidate.kind,
    kindLabel: KIND_LABELS[candidate.kind],
    title: candidate.title?.trim() !== '' && candidate.title !== undefined ? candidate.title : KIND_LABELS[candidate.kind],
    detail: joinParts(candidate.detail),
    keyword: candidate.keyword ?? '',
    tab: candidate.tab,
    resource: candidate.resource,
  }
}

function collectEvents(rows: HrNodeCalendarInput['rows'], schemaMap: HrNodeCalendarInput['schemaMap']): readonly HrNodeCalendarEvent[] {
  const candidates: EventCandidate[] = []
  const contracts = schemaMap.contracts
  for (const [index, row] of (rows.contracts ?? []).entries()) {
    const raw = statusRaw(contracts, row)
    candidates.push({
      row, index, kind: 'contract', date: dateOnly(row.end_date),
      title: fieldDisplay(contracts, row, 'employee_id') ?? fieldDisplay(contracts, row, 'contract_no'),
      detail: [fieldDisplay(contracts, row, 'contract_no'), statusText(contracts, row)],
      keyword: scalarText(row.contract_no), tab: 'employee', resource: 'contracts',
      closed: raw !== undefined && CLOSED_CONTRACT_STATUSES.has(raw),
    })
  }
  const probation = schemaMap['probation-reviews']
  for (const [index, row] of (rows['probation-reviews'] ?? []).entries()) {
    const raw = statusRaw(probation, row)
    candidates.push({
      row, index, kind: 'probation', date: dateOnly(row.due_date),
      title: fieldDisplay(probation, row, 'employee_id'),
      detail: [fieldDisplay(probation, row, 'review_no'), statusText(probation, row)],
      keyword: scalarText(row.review_no), tab: 'employee', resource: 'probation-reviews',
      closed: raw !== undefined && DONE_PROBATION_STATUSES.has(raw),
    })
  }
  const offboardings = schemaMap.offboardings
  for (const [index, row] of (rows.offboardings ?? []).entries()) {
    const raw = statusRaw(offboardings, row)
    candidates.push({
      row, index, kind: 'offboarding', date: dateOnly(row.last_work_date),
      title: fieldDisplay(offboardings, row, 'employee_id'),
      detail: [fieldDisplay(offboardings, row, 'offboarding_no'), statusText(offboardings, row)],
      keyword: scalarText(row.offboarding_no), tab: 'exit', resource: 'offboardings',
      closed: raw !== undefined && CLOSED_OFFBOARDING_STATUSES.has(raw),
    })
  }
  const onboarding = schemaMap['onboarding-tasks']
  for (const [index, row] of (rows['onboarding-tasks'] ?? []).entries()) {
    const raw = statusRaw(onboarding, row)
    candidates.push({
      row, index, kind: 'onboarding', date: dateOnly(row.due_date),
      title: fieldDisplay(onboarding, row, 'task_name') ?? fieldDisplay(onboarding, row, 'candidate_id')
        ?? fieldDisplay(onboarding, row, 'employee_id') ?? fieldDisplay(onboarding, row, 'task_no'),
      detail: [fieldDisplay(onboarding, row, 'task_no'), statusText(onboarding, row)],
      keyword: scalarText(row.task_no), tab: 'employee', resource: 'onboarding-tasks',
      closed: raw !== undefined && DONE_ONBOARDING_STATUSES.has(raw),
    })
  }
  const interviews = schemaMap.interviews
  for (const [index, row] of (rows.interviews ?? []).entries()) {
    const raw = statusRaw(interviews, row)
    candidates.push({
      row, index, kind: 'interview', date: dateOnly(row.scheduled_at),
      title: fieldDisplay(interviews, row, 'application_id') ?? fieldDisplay(interviews, row, 'interview_no'),
      detail: [fieldDisplay(interviews, row, 'interview_no'), `面试时间 ${timestampText(row.scheduled_at) ?? '未填写'}`],
      keyword: scalarText(row.interview_no), tab: 'recruit', resource: 'interviews',
      closed: raw !== undefined && raw !== 'SCHEDULED',
    })
  }
  const offers = schemaMap.offers
  for (const [index, row] of (rows.offers ?? []).entries()) {
    const raw = statusRaw(offers, row)
    candidates.push({
      row, index, kind: 'offer', date: dateOnly(row.planned_start_date),
      title: fieldDisplay(offers, row, 'candidate_id') ?? fieldDisplay(offers, row, 'offer_no'),
      detail: [fieldDisplay(offers, row, 'offer_no'), statusText(offers, row)],
      keyword: scalarText(row.offer_no), tab: 'recruit', resource: 'offers',
      closed: raw !== undefined && CLOSED_OFFER_STATUSES.has(raw),
    })
  }
  return candidates.flatMap((candidate) => {
    const event = buildEvent(candidate)
    return event === undefined ? [] : [event]
  })
}

/** 节点日历计算输入。 */
export interface HrNodeCalendarInput {
  readonly rows: Readonly<Record<string, readonly HrRecordRow[]>>
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today: string
  readonly horizonDays?: number
  /** 仅展示这些节点类型；缺省或空数组展示全部类型。 */
  readonly kinds?: readonly HrNodeCalendarKind[]
}

/**
 * 生成未来指定天数内的人力关键节点事件，按日期与节点类型排序。
 * @param input - 各资源记录、schema 映射、今天日期与未来天数。
 * @returns 位于 [today, today + horizonDays] 内的节点事件。
 */
export function hrNodeCalendarEvents(input: HrNodeCalendarInput): readonly HrNodeCalendarEvent[] {
  if (Object.keys(input.schemaMap).length === 0) return []
  const horizon = input.horizonDays ?? DEFAULT_HORIZON_DAYS
  const endDate = addDays(input.today, horizon)
  if (endDate === undefined) return []
  const kinds = input.kinds
  return collectEvents(input.rows, input.schemaMap)
    .filter(event => event.date >= input.today && event.date <= endDate)
    .filter(event => kinds === undefined || kinds.length === 0 || kinds.includes(event.kind))
    .sort((left, right) => left.date.localeCompare(right.date) || KIND_ORDER[left.kind] - KIND_ORDER[right.kind])
}

/**
 * 生成节点日历的完整展示模型，包含按周分组的日期格与未来节点列表。
 * @param input - 各资源记录、schema 映射、今天日期与未来天数。
 * @returns 日历网格、范围标签与节点列表。
 */
export function hrNodeCalendarModel(input: HrNodeCalendarInput): HrNodeCalendarModel {
  const horizon = input.horizonDays ?? DEFAULT_HORIZON_DAYS
  const todayTs = Date.parse(`${input.today}T00:00:00Z`)
  const endDate = addDays(input.today, horizon) ?? input.today
  const events = hrNodeCalendarEvents({ ...input, horizonDays: horizon })
  if (!Number.isFinite(todayTs)) {
    return {
      today: input.today, endDate, rangeLabel: `${input.today} 至 ${endDate}`,
      weekdays: NODE_CALENDAR_WEEKDAYS, weeks: [], events, total: events.length,
    }
  }
  const byDate = new Map<string, HrNodeCalendarEvent[]>()
  for (const event of events) {
    const list = byDate.get(event.date)
    if (list === undefined) byDate.set(event.date, [event])
    else list.push(event)
  }
  const mondayOffset = (new Date(todayTs).getUTCDay() + 6) % 7
  const totalDays = mondayOffset + horizon + 1
  const weekCount = Math.ceil(totalDays / 7)
  const weeks: HrNodeCalendarDay[][] = []
  for (let week = 0; week < weekCount; week += 1) {
    const days: HrNodeCalendarDay[] = []
    for (let weekDay = 0; weekDay < 7; weekDay += 1) {
      const offset = week * 7 + weekDay - mondayOffset
      const date = addDays(input.today, offset) ?? input.today
      days.push({
        date,
        day: Number(date.slice(8, 10)),
        inMonth: date.slice(0, 7) === input.today.slice(0, 7),
        isToday: offset === 0,
        inHorizon: offset >= 0 && offset <= horizon,
        events: byDate.get(date) ?? [],
      })
    }
    weeks.push(days)
  }
  return {
    today: input.today,
    endDate,
    rangeLabel: `${input.today.slice(5)} 至 ${endDate.slice(5)}`,
    weekdays: NODE_CALENDAR_WEEKDAYS,
    weeks,
    events,
    total: events.length,
  }
}
