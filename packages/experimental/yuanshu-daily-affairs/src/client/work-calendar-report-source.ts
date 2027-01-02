/**
 * 工作日历的日报与周报提交状态数据层：按可见月份与自然周读取本人提交状态。
 *
 * 只访问宿主同源只读代理，不依赖 React，不生成展示文案；读取失败保持未确认，不伪造未提交。
 */
import { parseDailyCalendar, parseWeeklyReport } from './my-work-report-parse.ts'
import { readAuth, readSource, resolveSourceDeps, type SourceOptions } from './source-shared.ts'

/** 日报或周报的提交状态；missing 表示当前区间内没有记录。 */
export type CalendarReportStatus = 'submitted' | 'draft' | 'missing'

/** 工作日历所需的日报与周报状态集合。 */
export interface WorkCalendarReportState {
  readonly days: Readonly<Record<string, 'submitted' | 'draft'>>
  readonly months: readonly string[]
  readonly weeks: Readonly<Record<string, CalendarReportStatus>>
}

/** 工作日历提交状态数据源。 */
export interface WorkCalendarReportSource {
  /**
   * 读取指定月份与自然周的提交状态。
   * @param months - 需要查询的月份（YYYY-MM）。
   * @param weekStarts - 需要查询的自然周起始日（YYYY-MM-DD，周一）。
   * @param signal - 请求取消信号。
   * @returns 已成功读取的状态集合；失败区间不出现在结果中。
   */
  load(months: readonly string[], weekStarts: readonly string[], signal: AbortSignal): Promise<WorkCalendarReportState>
}

/**
 * 创建工作日历提交状态线上数据源。
 * @param options - 可替换的 fetch 与 localStorage 读取器。
 * @returns 返回日报与周报提交状态读取实现。
 */
export function createLiveWorkCalendarReportSource(options: SourceOptions = {}): WorkCalendarReportSource {
  const { fetchImpl, storage } = resolveSourceDeps(options)
  return {
    async load(months, weekStarts, signal) {
      const auth = readAuth(storage)
      if (auth === undefined) return { days: {}, months: [], weeks: {} }
      const read = <T>(url: string, parse: (body: unknown) => T | undefined) =>
        readSource(fetchImpl, url, auth.headers, signal, storage, auth, parse)
      const [daily, weekly] = await Promise.all([
        Promise.all(months.map(async month => [
          month,
          await read(`/yuanshu-workbench/daily-reports/calendar?month=${encodeURIComponent(month)}`, parseDailyCalendar),
        ] as const)),
        Promise.all(weekStarts.map(async weekStart => [
          weekStart,
          await read(`/yuanshu-workbench/weekly-reports?period_start=${encodeURIComponent(weekStart)}`, parseWeeklyReport),
        ] as const)),
      ])
      signal.throwIfAborted()
      const days: Record<string, 'submitted' | 'draft'> = {}
      const loadedMonths: string[] = []
      for (const [month, result] of daily) {
        if (result.state !== 'ready') continue
        loadedMonths.push(month)
        for (const day of result.data.days) days[day.date] = day.status
      }
      const weeks: Record<string, CalendarReportStatus> = {}
      for (const [weekStart, result] of weekly) {
        if (result.state === 'ready') weeks[weekStart] = result.data?.status ?? 'missing'
      }
      return { days, months: loadedMonths, weeks }
    },
  }
}
