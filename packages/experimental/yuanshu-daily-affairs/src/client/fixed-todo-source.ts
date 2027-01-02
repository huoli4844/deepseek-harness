/**
 * 固定待办数据源：按当前日期生成每日「写日报」与每周「写周报」固定事项。
 *
 * 周报提醒日根据本地节假日缓存调整，并使用当日日报与当周周报提交状态标记完成情况。
 */
import type { MyWorkContributionData, MyWorkContributionEntry } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { MY_WORK_PANEL_ID } from './my-work-model.ts'
import { parseDailyCalendar, parseWeeklyReport } from './my-work-report-parse.ts'
import type { SourceOptions } from './source-shared.ts'
import { isAuthCurrent, readAuth, readSource, resolveSourceDeps } from './source-shared.ts'
import { addDays, fixedTodoItemsForDate, weeklyReportRemindersForDate } from './fixed-todos.ts'
import { createLiveHolidaySource, type HolidaySource } from './work-calendar-holidays.ts'

/** 固定待办贡献标识。 */
export const FIXED_TODO_CONTRIBUTION_ID = 'fixed-report-todos'

/** 固定待办数据源选项。 */
export interface FixedTodoSourceOptions extends SourceOptions {
  /** 可注入的当天日期（北京时间 YYYY-MM-DD），供测试使用。 */
  readonly today?: (() => string) | undefined
  /** 可替换的节假日数据源。 */
  readonly holidaySource?: HolidaySource | undefined
}

const LOADING_TEXT = '正在读取固定待办……'
const DENIED_TEXT = '登录状态已失效，无法读取固定待办。'
const FAILURE_TEXT = '固定待办读取失败，请稍后刷新重试。'
const EMPTY_TEXT = '当前没有固定的日报或周报待办。'

function beijingToday(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short' }).format(new Date())
}

function holidayYearsAround(date: string): readonly number[] {
  const startYear = Number(addDays(date, -21).slice(0, 4))
  const endYear = Number(addDays(date, 21).slice(0, 4))
  const years: number[] = []
  for (let year = startYear; year <= endYear; year++) years.push(year)
  return years
}

function emptyData(state: MyWorkContributionData['state']): MyWorkContributionData {
  return {
    state,
    items: [],
    loadingText: LOADING_TEXT,
    emptyText: EMPTY_TEXT,
    deniedText: DENIED_TEXT,
    failureText: FAILURE_TEXT,
  }
}

/**
 * 读取当前日期的固定待办贡献数据。
 * @param options - fetch、localStorage、日期与节假日数据源替换项。
 * @param signal - 请求取消信号。
 * @returns 固定待办事项与加载状态。
 */
export async function loadFixedTodoData(
  options: FixedTodoSourceOptions,
  signal: AbortSignal,
): Promise<MyWorkContributionData> {
  const { fetchImpl, storage } = resolveSourceDeps(options)
  const auth = readAuth(storage)
  if (auth === undefined) return emptyData('denied')
  const today = (options.today ?? beijingToday)()
  const holidaySource = options.holidaySource ?? createLiveHolidaySource({ fetch: options.fetch, storage: options.storage })
  const read = <T>(url: string, parse: (body: unknown) => T | undefined) =>
    readSource(fetchImpl, url, auth.headers, signal, storage, auth, parse)
  const [holidays, dailyCalendar] = await Promise.all([
    holidaySource.load(holidayYearsAround(today), signal),
    read(`/yuanshu-workbench/daily-reports/calendar?month=${encodeURIComponent(today.slice(0, 7))}`, parseDailyCalendar),
  ])
  const reminders = weeklyReportRemindersForDate(today, holidays)
  const weeklyResults = await Promise.all(reminders.map(reminder =>
    read(`/yuanshu-workbench/weekly-reports?period_start=${encodeURIComponent(reminder.weekStart)}`, parseWeeklyReport)))
  signal.throwIfAborted()
  if (!isAuthCurrent(storage, auth)) return emptyData('denied')
  const dailyStatus = dailyCalendar.state === 'ready'
    ? dailyCalendar.data.days.find(day => day.date === today)?.status
    : undefined
  const weeklyStatuses = new Map<string, 'draft' | 'submitted'>()
  reminders.forEach((reminder, index) => {
    const result = weeklyResults[index]
    if (result?.state === 'ready' && result.data !== null) {
      weeklyStatuses.set(reminder.weekStart, result.data.status)
    }
  })
  const items = fixedTodoItemsForDate(today, holidays, dailyStatus, weeklyStatuses)
  return {
    state: 'ready',
    items,
    summary: `共 ${items.length} 项 · 每日写日报，每周五写周报，节假日提前提醒`,
    loadingText: LOADING_TEXT,
    emptyText: EMPTY_TEXT,
    deniedText: DENIED_TEXT,
    failureText: FAILURE_TEXT,
  }
}

/**
 * 创建内置的固定待办贡献定义，供「我的工作」统一汇总与展示。
 * @param options - 固定待办数据源替换项。
 * @returns 我的工作贡献条目。
 */
export function createFixedTodoContribution(options: FixedTodoSourceOptions = {}): MyWorkContributionEntry {
  return {
    id: FIXED_TODO_CONTRIBUTION_ID,
    title: '固定待办',
    placement: 'main',
    order: 1,
    items: {
      panelId: MY_WORK_PANEL_ID,
      openLabel: '打开工作日历',
      load: signal => loadFixedTodoData(options, signal),
    },
  }
}
