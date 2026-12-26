/** 招聘与配置工作台视图模型：从候选人、应聘、面试与录用记录派生 KPI、招聘漏斗、待办、渠道与本周面试，不访问网络。 */
import type { ChartSpec } from '../../charts/model.ts'
import { dateOnly, fieldDisplay, rowId, scalarText, statusRaw, statusText, timestampText } from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'

/** 招聘工作台顶部关键指标。 */
export interface HrRecruitKpi {
  readonly id: string
  readonly label: string
  readonly value: string | undefined
  readonly detail: string
  readonly tone: 'primary' | 'info' | 'warn' | 'success'
}

/** 招聘工作台今日待办条目。 */
export interface HrRecruitTodo {
  readonly key: string
  readonly type: string
  readonly object: string
  readonly detail: string
  readonly keyword: string
  readonly resource: 'interviews' | 'offers'
  readonly sortKey: string
}

/** 候选人招聘来源分布。 */
export interface HrRecruitChannel {
  readonly name: string
  readonly count: number
  readonly share: string | undefined
}

/** 本周待进行面试。 */
export interface HrRecruitInterview {
  readonly key: string
  readonly title: string
  readonly time: string | undefined
  readonly detail: string
  readonly keyword: string
}

/** 招聘工作台展示模型。 */
export interface HrRecruitWorkbenchModel {
  readonly kpis: readonly HrRecruitKpi[]
  readonly funnel: ChartSpec | undefined
  readonly channels: readonly HrRecruitChannel[]
  readonly channelNote: string | undefined
  readonly todo: readonly HrRecruitTodo[]
  readonly todoCount: number
  readonly interviews: readonly HrRecruitInterview[]
}

/** 招聘工作台计算输入。 */
export interface HrRecruitWorkbenchInput {
  readonly rows: Readonly<Record<string, readonly HrRecordRow[] | undefined>>
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today: string
}

const PENDING_OFFER_STATUSES: ReadonlySet<string> = new Set(['PENDING_APPROVAL', 'COMPENSATION_PENDING', 'RETURNED'])
const INTERVIEW_OPEN_STATUS = 'SCHEDULED'
const UPCOMING_DAYS = 7
const DAY_MS = 86_400_000

function addDays(date: string, days: number): string | undefined {
  const parsed = Date.parse(`${date}T00:00:00Z`)
  if (!Number.isFinite(parsed)) return undefined
  return new Date(parsed + days * DAY_MS).toISOString().slice(0, 10)
}

function joinParts(parts: readonly (string | undefined)[]): string {
  return parts.filter((part): part is string => part !== undefined && part !== '').join(' · ')
}

function countText(value: number | undefined): string | undefined {
  return value === undefined ? undefined : value.toLocaleString('zh-CN')
}

function funnelOf(applications: readonly HrRecordRow[] | undefined,
  schema: HrResourceSchema | undefined): ChartSpec | undefined {
  if (applications === undefined) return undefined
  const order = schema?.states ?? [...new Set(applications
    .map(row => statusRaw(schema, row))
    .filter((value): value is string => value !== undefined))]
  const items = order.flatMap((value) => {
    const count = applications.filter(row => statusRaw(schema, row) === value).length
    return count > 0 ? [{ name: schema?.statusLabels[value] ?? value, value: count }] : []
  })
  if (items.length === 0) return undefined
  return { kind: 'funnel', title: '招聘漏斗', unit: '人', items }
}

function channelsOf(candidates: readonly HrRecordRow[] | undefined,
  schema: HrResourceSchema | undefined): { readonly channels: readonly HrRecruitChannel[]; readonly channelNote: string | undefined } {
  if (candidates === undefined) return { channels: [], channelNote: undefined }
  if (candidates.length === 0) return { channels: [], channelNote: '暂无候选人记录，暂无法统计招聘来源。' }
  const counts = new Map<string, number>()
  for (const row of candidates) {
    const name = fieldDisplay(schema, row, 'source') ?? '未填写'
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  const channels: HrRecruitChannel[] = [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([name, count]) => ({
      name, count, share: candidates.length > 0 ? `${(count / candidates.length * 100).toFixed(1)}%` : undefined,
    }))
  const allMissing = channels.every(channel => channel.name === '未填写')
  return { channels, channelNote: allMissing ? '候选人尚未填写招聘来源。' : undefined }
}

function todoOf(rows: HrRecruitWorkbenchInput['rows'],
  schemaMap: HrRecruitWorkbenchInput['schemaMap']): readonly HrRecruitTodo[] {
  const items: HrRecruitTodo[] = []
  const interviewSchema = schemaMap.interviews
  for (const [index, row] of (rows.interviews ?? []).entries()) {
    if (statusRaw(interviewSchema, row) !== INTERVIEW_OPEN_STATUS) continue
    const no = fieldDisplay(interviewSchema, row, 'interview_no')
    const object = fieldDisplay(interviewSchema, row, 'application_id') ?? no ?? `面试 #${rowId(row) ?? String(index)}`
    items.push({
      key: `interview-${rowId(row) ?? String(index)}`,
      type: '面试待跟进',
      object,
      detail: joinParts([no, `面试时间 ${timestampText(row.scheduled_at) ?? '未填写'}`]),
      keyword: scalarText(row.interview_no) ?? '',
      resource: 'interviews',
      sortKey: scalarText(row.scheduled_at) ?? '9999',
    })
  }
  const offerSchema = schemaMap.offers
  for (const [index, row] of (rows.offers ?? []).entries()) {
    const raw = statusRaw(offerSchema, row)
    if (raw === undefined || !PENDING_OFFER_STATUSES.has(raw)) continue
    const no = fieldDisplay(offerSchema, row, 'offer_no')
    const planned = dateOnly(row.planned_start_date)
    items.push({
      key: `offer-${rowId(row) ?? String(index)}`,
      type: '录用单待处理',
      object: fieldDisplay(offerSchema, row, 'candidate_id') ?? no ?? `录用单 #${rowId(row) ?? String(index)}`,
      detail: joinParts([no, statusText(offerSchema, row) ?? '状态未知', planned === undefined ? undefined : `计划到岗 ${planned}`]),
      keyword: scalarText(row.offer_no) ?? '',
      resource: 'offers',
      sortKey: planned ?? '9999',
    })
  }
  return items.sort((left, right) => left.sortKey.localeCompare(right.sortKey))
}

function upcomingInterviews(interviews: readonly HrRecordRow[] | undefined,
  schema: HrResourceSchema | undefined, today: string): readonly HrRecruitInterview[] {
  if (interviews === undefined) return []
  const end = addDays(today, UPCOMING_DAYS)
  if (end === undefined) return []
  const entries: (HrRecruitInterview & { readonly at: string })[] = []
  for (const [index, row] of interviews.entries()) {
    if (statusRaw(schema, row) !== INTERVIEW_OPEN_STATUS) continue
    const date = dateOnly(row.scheduled_at)
    if (date === undefined || date < today || date > end) continue
    const no = fieldDisplay(schema, row, 'interview_no')
    const interviewer = fieldDisplay(schema, row, 'interviewer_user_id')
    const time = timestampText(row.scheduled_at)
    entries.push({
      key: `interview-${rowId(row) ?? String(index)}`,
      title: fieldDisplay(schema, row, 'application_id') ?? no ?? `面试 #${rowId(row) ?? String(index)}`,
      time,
      detail: joinParts([`面试时间 ${time ?? '未填写'}`,
        interviewer === undefined ? undefined : `面试官 ${interviewer}`]),
      keyword: scalarText(row.interview_no) ?? '',
      at: scalarText(row.scheduled_at) ?? '',
    })
  }
  return entries.sort((left, right) => left.at.localeCompare(right.at))
}

/**
 * 生成招聘与配置工作台展示模型。
 * @param input - 候选人、应聘、面试与录用记录、schema 映射与今天日期。
 * @returns KPI、招聘漏斗、待办、渠道分布与本周面试；缺失资源保留未定义状态。
 */
export function hrRecruitWorkbench({ rows, schemaMap, today }: HrRecruitWorkbenchInput): HrRecruitWorkbenchModel {
  const applications = rows.applications
  const candidates = rows.candidates
  const interviews = rows.interviews
  const offers = rows.offers
  const openInterviews = interviews === undefined ? undefined
    : interviews.filter(row => statusRaw(schemaMap.interviews, row) === INTERVIEW_OPEN_STATUS).length
  const pendingOffers = offers === undefined ? undefined
    : offers.filter((row) => {
      const raw = statusRaw(schemaMap.offers, row)
      return raw !== undefined && PENDING_OFFER_STATUSES.has(raw)
    }).length
  const kpis: readonly HrRecruitKpi[] = [
    { id: 'candidates', label: '在库候选人', value: countText(candidates?.length), detail: '候选人库当前可见记录', tone: 'primary' },
    { id: 'applications', label: '应聘记录', value: countText(applications?.length), detail: '岗位应聘记录合计', tone: 'info' },
    { id: 'interviews', label: '待面试', value: countText(openInterviews), detail: '状态为已安排的面试', tone: 'info' },
    { id: 'offers', label: '待处理录用单', value: countText(pendingOffers), detail: '待定薪、待审批或被退回的录用单', tone: 'warn' },
  ]
  const todo = todoOf(rows, schemaMap)
  const channelResult = channelsOf(candidates, schemaMap.candidates)
  return {
    kpis,
    funnel: funnelOf(applications, schemaMap.applications),
    channels: channelResult.channels,
    channelNote: channelResult.channelNote,
    todo,
    todoCount: todo.length,
    interviews: upcomingInterviews(interviews, schemaMap.interviews, today),
  }
}
