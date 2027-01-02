/** 工作日历节假日读取 hook：按可见年份加载并释放过期请求。 */
import { useEffect, useState } from 'react'
import {
  createLiveHolidaySource,
  EMPTY_HOLIDAY_CALENDAR,
  type HolidayCalendar,
  type HolidaySource,
} from './work-calendar-holidays.ts'

/**
 * 读取指定年份的节假日集合。
 * @param years - 需要加载的年份。
 * @param source - 可替换的节假日数据源，供测试注入。
 * @returns 当前可用的节假日集合。
 */
export function useWorkCalendarHolidays(
  years: readonly number[],
  source?: HolidaySource,
): HolidayCalendar {
  const key = years.join(',')
  const [calendar, setCalendar] = useState<HolidayCalendar>(EMPTY_HOLIDAY_CALENDAR)
  useEffect(() => {
    if (key === '') {
      setCalendar(EMPTY_HOLIDAY_CALENDAR)
      return
    }
    const controller = new AbortController()
    const runner = source ?? createLiveHolidaySource()
    const requested = key.split(',').map(Number).filter(Number.isInteger)
    void runner.load(requested, controller.signal).then((next) => {
      if (!controller.signal.aborted) setCalendar(next)
    }, (_error: unknown) => {
      // 节假日读取失败时保持空集合，工作日历其余内容继续展示。
      if (!controller.signal.aborted) setCalendar(EMPTY_HOLIDAY_CALENDAR)
    })
    return () => { controller.abort() }
  }, [key, source])
  return calendar
}
