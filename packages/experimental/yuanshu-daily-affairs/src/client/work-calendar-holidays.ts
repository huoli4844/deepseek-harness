/**
 * 工作日历节假日数据层：读取宿主本地节假日数据库投影，合并各年休假与调休补班日期。
 *
 * 只访问宿主同源代理，不依赖 React，不生成展示文案；缺失或失败时保持空集合。
 */
import type { SourceOptions } from './source-shared.ts'
import { readAuth, readSource, resolveSourceDeps } from './source-shared.ts'
import { businessData, record } from './parse-utils.ts'

/** 单个日期的节假日标记：法定休息或调休补班。 */
export type HolidayDayKind = 'rest' | 'workday'

/** 一年的节假日数据。 */
export interface HolidayYear {
  readonly year: number
  readonly rests: readonly string[]
  readonly workdays: readonly string[]
}

/** 合并后的节假日日期集合。 */
export interface HolidayCalendar {
  readonly rests: ReadonlySet<string>
  readonly workdays: ReadonlySet<string>
}

/** 空节假日集合；未登录或读取失败时使用。 */
export const EMPTY_HOLIDAY_CALENDAR: HolidayCalendar = {
  rests: new Set<string>(),
  workdays: new Set<string>(),
}

/** 工作日历节假日数据源。 */
export interface HolidaySource {
  /**
   * 读取指定年份的节假日数据。
   * @param years - 需要读取的年份列表。
   * @param signal - 请求取消信号。
   * @returns 合并后的休假日与调休补班日集合。
   */
  load(years: readonly number[], signal: AbortSignal): Promise<HolidayCalendar>
}

function parseDates(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value)) return undefined
  const dates: string[] = []
  for (const item of value) {
    if (typeof item !== 'string' || !/^\d{4}-\d{2}-\d{2}$/u.test(item)) return undefined
    dates.push(item)
  }
  return dates
}

/**
 * 解析宿主节假日接口返回的年度数据。
 * @param body - 已解析的 JSON 响应体。
 * @returns 年度节假日；字段缺失或格式非法时返回 undefined。
 */
export function parseHolidayYear(body: unknown): HolidayYear | undefined {
  const data = record(businessData(body))
  if (data === undefined) return undefined
  const year = typeof data.year === 'number' && Number.isInteger(data.year) ? data.year : undefined
  const rests = parseDates(data.rests)
  const workdays = parseDates(data.workdays)
  if (year === undefined || rests === undefined || workdays === undefined) return undefined
  return { year, rests, workdays }
}

/**
 * 合并多个年度节假日数据。
 * @param years - 年度节假日列表。
 * @returns 去重后的节假日集合。
 */
export function mergeHolidayYears(years: readonly HolidayYear[]): HolidayCalendar {
  const rests = new Set<string>()
  const workdays = new Set<string>()
  for (const year of years) {
    for (const date of year.rests) rests.add(date)
    for (const date of year.workdays) workdays.add(date)
  }
  return { rests, workdays }
}

/**
 * 创建线上节假日数据源。
 * @param options - 可替换的 fetch 与 localStorage 读取器。
 * @returns 读取各年节假日并合并的实现。
 */
export function createLiveHolidaySource(options: SourceOptions = {}): HolidaySource {
  const { fetchImpl, storage } = resolveSourceDeps(options)
  return {
    async load(years, signal) {
      if (years.length === 0) return EMPTY_HOLIDAY_CALENDAR
      const auth = readAuth(storage)
      if (auth === undefined) return EMPTY_HOLIDAY_CALENDAR
      const results = await Promise.all([...new Set(years)].map(year =>
        readSource(fetchImpl, `/yuanshu-workbench/holidays?year=${year}`, auth.headers, signal, storage, auth, parseHolidayYear)))
      signal.throwIfAborted()
      return mergeHolidayYears(results.flatMap(result => result.state === 'ready' ? [result.data] : []))
    },
  }
}

/** 计算日期对应的 ISO 星期序号（周一为 1，周日为 7）。 */
export function weekdayOf(iso: string): number {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay()
  return day === 0 ? 7 : day
}

/**
 * 判断指定日期是否为工作日：调休补班优先按工作日处理，节假日休息日按非工作日处理。
 * @param calendar - 节假日集合。
 * @param iso - 日期（YYYY-MM-DD）。
 * @returns 为工作日时返回 true。
 */
export function isWorkday(calendar: HolidayCalendar | undefined, iso: string): boolean {
  if (calendar?.workdays.has(iso) === true) return true
  if (calendar?.rests.has(iso) === true) return false
  return weekdayOf(iso) <= 5
}

/**
 * 读取日期上的节假日标记。
 * @param calendar - 节假日集合。
 * @param iso - 日期（YYYY-MM-DD）。
 * @returns 休假日、调休补班日或 undefined。
 */
export function holidayKindOf(calendar: HolidayCalendar | undefined, iso: string): HolidayDayKind | undefined {
  if (calendar === undefined) return undefined
  if (calendar.workdays.has(iso)) return 'workday'
  if (calendar.rests.has(iso)) return 'rest'
  return undefined
}
