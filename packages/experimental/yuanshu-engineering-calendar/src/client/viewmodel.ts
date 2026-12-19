/**
 * 工作台日程视图模型：把里程碑与风险任务投影按月分组，并保留无法确认日期的原始事项。
 *
 * 纯函数，不依赖 React、网络或展示组件；缺失字段统一用占位符表示，不猜日期、不补造数量。
 */
import type {
  SectionLoadResult,
  WorkbenchCalendarItem,
  WorkbenchCalendarMilestone,
  WorkbenchCalendarSnapshot,
} from './model.ts'

/** 字段缺失时的统一占位符。 */
const PLACEHOLDER = '— — —'

/** 来源标签：两个分区均来自宿主岗位工作台投影 A。 */
const SOURCE_TEXT = '来源：岗位工作台投影 A'

/** 无法从原始文本确认日期时的分组键与标题。 */
const UNDATED_KEY = 'undated'
const UNDATED_LABEL = '日期待确认'

/** 条目类型；与字段投影一致，不扩展未确认类别。 */
export type WorkbenchCalendarKind = 'milestone' | 'risk' | 'task'

/** 日历着色语义：风险、任务与里程碑分别使用危险、提醒与主色。 */
export type WorkbenchCalendarTone = 'danger' | 'warn' | 'accent'

/** 工作台日程视图模式：月历网格或按月分组列表。 */
export type WorkbenchCalendarViewMode = 'calendar' | 'list'

/** 展示字段：标签与值均保留接口原始含义。 */
export interface WorkbenchCalendarFieldView {
  readonly label: string
  readonly value: string
}

/** 单条工作台日程展示模型。 */
export interface WorkbenchCalendarEntryView {
  readonly key: string
  readonly kind: WorkbenchCalendarKind
  readonly kindLabel: string
  readonly tone: WorkbenchCalendarTone
  readonly title: string
  readonly date: string | undefined
  readonly dateText: string
  readonly sourceText: string
  readonly fields: readonly WorkbenchCalendarFieldView[]
}

/** 日历月视图中的单个日期格；前后补齐的占位格为 null。 */
export interface WorkbenchCalendarDayCell {
  readonly iso: string
  readonly day: number
  readonly isToday: boolean
  readonly entries: readonly WorkbenchCalendarEntryView[]
}

/** 日历月视图：标题与按周补齐的日期格。 */
export interface WorkbenchCalendarMonthView {
  readonly monthKey: string
  readonly title: string
  readonly cells: readonly (WorkbenchCalendarDayCell | null)[]
}

/** 工作台日程月历展示模型：当前月份、选中详情、今日安排、近期事项与待确认日期条目。 */
export interface WorkbenchCalendarAgendaView {
  readonly todayIso: string
  readonly month: WorkbenchCalendarMonthView
  readonly selected: WorkbenchCalendarEntryView | undefined
  readonly todayEntries: readonly WorkbenchCalendarEntryView[]
  readonly upcomingEntries: readonly WorkbenchCalendarEntryView[]
  readonly undatedEntries: readonly WorkbenchCalendarEntryView[]
}

/** 按月份或「日期待确认」分组后的条目列表。 */
export interface WorkbenchCalendarGroupView {
  readonly key: string
  readonly label: string
  readonly entries: readonly WorkbenchCalendarEntryView[]
}

/** 单个分区未就绪时的提示。 */
export interface WorkbenchCalendarNotice {
  readonly key: 'calendar' | 'assistant'
  readonly text: string
}

/** 工作台日程视图模型。 */
export interface WorkbenchCalendarModel {
  readonly sourceText: string
  readonly groups: readonly WorkbenchCalendarGroupView[]
  /** 全部条目按确认日期升序排列，日期待确认条目位于末尾。 */
  readonly entries: readonly WorkbenchCalendarEntryView[]
  readonly totalCount: number
  readonly milestoneCount: number | undefined
  readonly assistantCount: number | undefined
  readonly notices: readonly WorkbenchCalendarNotice[]
  readonly emptyText: string | undefined
}

/** 工作台日程视图状态：容器加载状态与展示模型合并后的结果。 */
export type WorkbenchCalendarViewState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'login-required' }
  | { readonly kind: 'failure' }
  | { readonly kind: 'ready'; readonly model: WorkbenchCalendarModel }

/**
 * 从原始文本中提取可确认的公历日期。
 * 只接受 `YYYY-MM-DD` 且真实存在的日期，其余文本一律视为无法确认，不推断相对日期。
 */
function confirmedDate(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const match = /(?:^|[^\d])(\d{4})-(\d{2})-(\d{2})(?!\d)/.exec(value)
  if (match === null) return undefined
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return undefined
  }
  return `${match[1]}-${match[2]}-${match[3]}`
}

/** 月份分组标题。 */
function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-')
  return `${year} 年 ${Number(month)} 月`
}

/** 构造里程碑条目；detail 原样保留，缺失时仅显示占位符。 */
function milestoneEntry(row: WorkbenchCalendarMilestone, index: number): WorkbenchCalendarEntryView {
  const date = confirmedDate(row.detail)
  return {
    key: `milestone:${index}`,
    kind: 'milestone',
    kindLabel: '里程碑',
    tone: 'accent',
    title: row.title,
    date,
    dateText: date ?? UNDATED_LABEL,
    sourceText: SOURCE_TEXT,
    fields: [{ label: '详情', value: row.detail.trim() === '' ? PLACEHOLDER : row.detail }],
  }
}

/** 构造风险或任务条目；缺失字段以占位符展示，截止时间保留原始值。 */
function assistantEntry(item: WorkbenchCalendarItem): WorkbenchCalendarEntryView {
  const date = confirmedDate(item.deadline)
  const kindLabel = item.kind === 'risk' ? '风险' : '任务'
  return {
    key: `assistant:${item.kind}:${item.id}`,
    kind: item.kind,
    kindLabel,
    tone: item.kind === 'risk' ? 'danger' : 'warn',
    title: item.title,
    date,
    dateText: date ?? UNDATED_LABEL,
    sourceText: SOURCE_TEXT,
    fields: [
      { label: '编号', value: item.code ?? PLACEHOLDER },
      { label: '项目', value: item.project ?? PLACEHOLDER },
      { label: '负责人', value: item.owner ?? PLACEHOLDER },
      { label: '截止时间', value: item.deadline ?? PLACEHOLDER },
      { label: '状态', value: item.status ?? PLACEHOLDER },
    ],
  }
}

/** 分区未就绪时的提示文案。 */
function sectionNotice(label: string, state: 'login-required' | 'denied' | 'failure'): string {
  if (state === 'login-required') return `未登录或登录已失效，请先登录后查看${label}。`
  if (state === 'denied') return `当前账号无权读取${label}，请联系管理员开通权限。`
  return `${label}读取失败，请稍后刷新重试。`
}

/** 汇总一个分区的未就绪提示与条数。 */
function collectSection<T extends readonly unknown[]>(
  key: 'calendar' | 'assistant',
  label: string,
  result: SectionLoadResult<T>,
): { readonly notice: WorkbenchCalendarNotice | undefined; readonly count: number | undefined } {
  if (result.state === 'ready') return { notice: undefined, count: result.data.length }
  return { notice: { key, text: sectionNotice(label, result.state) }, count: undefined }
}

/** 按月分组并保持日期升序，无法确认日期的条目统一放入末尾分组。 */
function groupEntries(entries: readonly WorkbenchCalendarEntryView[]): readonly WorkbenchCalendarGroupView[] {
  const dated = entries.filter(entry => entry.date !== undefined)
  dated.sort((left, right) => (left.date ?? '').localeCompare(right.date ?? ''))
  const months = new Map<string, WorkbenchCalendarEntryView[]>()
  for (const entry of dated) {
    const monthKey = entry.date?.slice(0, 7) ?? ''
    const list = months.get(monthKey)
    if (list === undefined) months.set(monthKey, [entry])
    else list.push(entry)
  }
  const groups: WorkbenchCalendarGroupView[] = []
  for (const [monthKey, monthEntries] of months) {
    groups.push({ key: `month:${monthKey}`, label: monthLabel(monthKey), entries: monthEntries })
  }
  const undated = entries.filter(entry => entry.date === undefined)
  if (undated.length > 0) groups.push({ key: UNDATED_KEY, label: UNDATED_LABEL, entries: undated })
  return groups
}

/**
 * 构造工作台日程视图模型。
 * @param snapshot - 数据层读取到的两个分区结果。
 * @returns 分组后的条目、真实条数、未就绪提示与空态说明。
 */
export function buildWorkbenchCalendarViewModel(snapshot: WorkbenchCalendarSnapshot): WorkbenchCalendarModel {
  const calendar = collectSection('calendar', '里程碑', snapshot.calendar)
  const assistant = collectSection('assistant', '风险与任务', snapshot.assistant)
  const entries: WorkbenchCalendarEntryView[] = []
  if (snapshot.calendar.state === 'ready') {
    snapshot.calendar.data.forEach((row, index) => { entries.push(milestoneEntry(row, index)) })
  }
  if (snapshot.assistant.state === 'ready') {
    for (const item of snapshot.assistant.data) entries.push(assistantEntry(item))
  }
  const notices = [calendar.notice, assistant.notice].filter(
    (notice): notice is WorkbenchCalendarNotice => notice !== undefined,
  )
  const readySections = Number(snapshot.calendar.state === 'ready') + Number(snapshot.assistant.state === 'ready')
  const totalCount = entries.length
  const emptyText = totalCount > 0 || readySections === 0
    ? undefined
    : notices.length > 0
      ? '当前已读取的投影未返回任何事项；未就绪来源见上方提示，不补造日程。'
      : '宿主岗位工作台投影未返回里程碑或任务/风险截止事项；此处只展示投影实际返回的数据，不补造日程。'
  const groups = groupEntries(entries)
  return {
    sourceText: SOURCE_TEXT,
    groups,
    entries: groups.flatMap(group => group.entries),
    totalCount,
    milestoneCount: calendar.count,
    assistantCount: assistant.count,
    notices,
    emptyText,
  }
}

/** 两位数字补零。 */
function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 解析 YYYY-MM 月份键。 */
function parseMonthKey(monthKey: string): { readonly year: number; readonly month: number } | undefined {
  const match = /^(\d{4})-(\d{2})$/u.exec(monthKey)
  if (match === null) return undefined
  const year = Number(match[1])
  const month = Number(match[2])
  if (month < 1 || month > 12) return undefined
  return { year, month }
}

/**
 * 按偏移月数平移月份键。
 * @param monthKey - YYYY-MM 月份键。
 * @param delta - 偏移月数，正数向后、负数向前。
 * @returns 平移后的 YYYY-MM 月份键；输入非法时原样返回。
 */
export function shiftMonthKey(monthKey: string, delta: number): string {
  const parsed = parseMonthKey(monthKey)
  if (parsed === undefined) return monthKey
  const date = new Date(parsed.year, parsed.month - 1 + delta, 1)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`
}

/**
 * 选择默认展示月份：今日所在月有事项或全部条目均无日期时取今日月份，否则取距今日最近的已确认日期所在月份。
 * @param model - 工作台日程视图模型。
 * @param todayIso - 今日日期 YYYY-MM-DD。
 * @returns 默认展示的 YYYY-MM 月份键。
 */
export function defaultWorkbenchCalendarMonth(model: WorkbenchCalendarModel, todayIso: string): string {
  const todayMonth = todayIso.slice(0, 7)
  const dated = model.entries.filter((entry): entry is WorkbenchCalendarEntryView & { readonly date: string } => entry.date !== undefined)
  if (dated.length === 0 || dated.some(entry => entry.date.slice(0, 7) === todayMonth)) return todayMonth
  const todayTime = Date.parse(`${todayIso}T00:00:00Z`)
  let bestMonth = dated[0]?.date.slice(0, 7) ?? todayMonth
  let bestDiff = Number.POSITIVE_INFINITY
  for (const entry of dated) {
    const diff = Math.abs(Date.parse(`${entry.date}T00:00:00Z`) - todayTime)
    if (diff < bestDiff) {
      bestDiff = diff
      bestMonth = entry.date.slice(0, 7)
    }
  }
  return bestMonth
}

/** 构造指定月份的月视图，周一为一周开头，前后以占位格补齐整周。 */
function buildMonthView(model: WorkbenchCalendarModel, monthKey: string, todayIso: string): WorkbenchCalendarMonthView {
  const parsed = parseMonthKey(monthKey) ?? parseMonthKey(todayIso.slice(0, 7))
  if (parsed === undefined) return { monthKey, title: monthKey, cells: [] }
  const normalizedKey = `${parsed.year}-${pad2(parsed.month)}`
  const first = new Date(parsed.year, parsed.month - 1, 1)
  const offset = (first.getDay() + 6) % 7
  const dayCount = new Date(parsed.year, parsed.month, 0).getDate()
  const totalCells = Math.ceil((offset + dayCount) / 7) * 7
  const byDate = new Map<string, WorkbenchCalendarEntryView[]>()
  for (const entry of model.entries) {
    if (entry.date === undefined) continue
    const list = byDate.get(entry.date)
    if (list === undefined) byDate.set(entry.date, [entry])
    else list.push(entry)
  }
  const cells: (WorkbenchCalendarDayCell | null)[] = []
  for (let index = 0; index < totalCells; index++) {
    if (index < offset || index >= offset + dayCount) {
      cells.push(null)
      continue
    }
    const day = index - offset + 1
    const iso = `${normalizedKey}-${pad2(day)}`
    cells.push({ iso, day, isToday: iso === todayIso, entries: byDate.get(iso) ?? [] })
  }
  return { monthKey: normalizedKey, title: monthLabel(normalizedKey), cells }
}

/**
 * 构造工作台日程月历展示模型。
 * @param model - 工作台日程基础视图模型。
 * @param monthKey - 当前展示的 YYYY-MM 月份键。
 * @param todayIso - 今日日期 YYYY-MM-DD。
 * @param selectedKey - 当前选中事项键，未选中时省略。
 * @returns 月视图、选中详情、今日安排、近期事项与日期待确认条目。
 */
export function buildWorkbenchCalendarAgenda(
  model: WorkbenchCalendarModel,
  monthKey: string,
  todayIso: string,
  selectedKey?: string,
): WorkbenchCalendarAgendaView {
  const entryByKey = new Map(model.entries.map(entry => [entry.key, entry]))
  const selected = selectedKey === undefined ? undefined : entryByKey.get(selectedKey)
  const dated = model.entries.filter((entry): entry is WorkbenchCalendarEntryView & { readonly date: string } => entry.date !== undefined)
  return {
    todayIso,
    month: buildMonthView(model, monthKey, todayIso),
    selected,
    todayEntries: dated.filter(entry => entry.date === todayIso),
    upcomingEntries: dated.filter(entry => entry.date > todayIso).slice(0, 8),
    undatedEntries: model.entries.filter(entry => entry.date === undefined),
  }
}
