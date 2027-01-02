/**
 * 固定待办规则：每人每天写日报，每周五写周报；周报遇节假日提前到节假日的前一天提醒。
 *
 * 纯函数，不依赖 React 或网络；日期统一使用北京时间无时区日期（YYYY-MM-DD）。
 */
import type { PluginWorkItem } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HolidayCalendar } from './work-calendar-holidays.ts'
import { isWorkday, weekdayOf } from './work-calendar-holidays.ts'

/** 日报或周报的提交状态。 */
export type FixedReportStatus = 'draft' | 'submitted'

/** 某一周的周报提醒日期。 */
export interface WeeklyReportReminder {
  readonly weekStart: string
  readonly weekEnd: string
  readonly dueDate: string
  /** 周报是否因节假日提前提醒。 */
  readonly shifted: boolean
}

/**
 * 日期加减天数。
 * @param date - 起始日期（YYYY-MM-DD）。
 * @param days - 偏移天数。
 * @returns 偏移后的日期。
 */
export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

/**
 * 计算日期所在自然周的周一。
 * @param date - 日期（YYYY-MM-DD）。
 * @returns 该周周一日期。
 */
export function weekStartOf(date: string): string {
  return addDays(date, 1 - weekdayOf(date))
}

/**
 * 计算某一自然周的周报提醒日期：默认周五；周五为节假日休息时提前到节假日的前一天工作日。
 * @param weekStart - 自然周周一（YYYY-MM-DD）。
 * @param holidays - 节假日集合；缺失时按常规工作日判断。
 * @returns 该周周报提醒日期。
 */
export function weeklyReportReminderDate(weekStart: string, holidays: HolidayCalendar | undefined): string {
  const friday = addDays(weekStart, 4)
  if (isWorkday(holidays, friday)) return friday
  let firstRest = friday
  for (let offset = 0; offset <= 4; offset++) {
    const date = addDays(weekStart, offset)
    if (holidays?.rests.has(date) === true) {
      firstRest = date
      break
    }
  }
  let candidate = addDays(firstRest, -1)
  for (let step = 0; step < 14; step++) {
    if (isWorkday(holidays, candidate)) return candidate
    candidate = addDays(candidate, -1)
  }
  return friday
}

/**
 * 读取指定日期命中的周报提醒（含下一周提前到本周的提醒）。
 * @param date - 当前日期（YYYY-MM-DD）。
 * @param holidays - 节假日集合。
 * @returns 命中当天的周报提醒列表。
 */
export function weeklyReportRemindersForDate(
  date: string,
  holidays: HolidayCalendar | undefined,
): readonly WeeklyReportReminder[] {
  const weeks = [weekStartOf(date), weekStartOf(addDays(date, 7))]
  return weeks.flatMap((weekStart) => {
    const dueDate = weeklyReportReminderDate(weekStart, holidays)
    if (dueDate !== date) return []
    const friday = addDays(weekStart, 4)
    return [{
      weekStart,
      weekEnd: addDays(weekStart, 6),
      dueDate,
      shifted: dueDate !== friday,
    }]
  })
}

function statusFields(
  status: FixedReportStatus | undefined,
): { readonly status: string; readonly tone: 'ok' | 'neutral' | 'warn'; readonly done: boolean } {
  if (status === 'submitted') return { status: '已提交', tone: 'ok', done: true }
  if (status === 'draft') return { status: '草稿', tone: 'neutral', done: false }
  return { status: '待填写', tone: 'warn', done: false }
}

/**
 * 构造指定日期的固定待办事项。
 * @param date - 日期（YYYY-MM-DD）。
 * @param holidays - 节假日集合。
 * @param dailyStatus - 当日日报提交状态；未查询到时为 undefined。
 * @param weeklyStatuses - 按自然周周一索引的周报提交状态。
 * @returns 当日固定待办列表。
 */
export function fixedTodoItemsForDate(
  date: string,
  holidays: HolidayCalendar | undefined,
  dailyStatus: FixedReportStatus | undefined,
  weeklyStatuses: ReadonlyMap<string, FixedReportStatus>,
): readonly PluginWorkItem[] {
  const items: PluginWorkItem[] = []
  // 节假日休息日与普通周末不提示写日报；调休补班日仍按工作日生成。
  if (isWorkday(holidays, date)) {
    const daily = statusFields(dailyStatus)
    items.push({
      id: `daily-report:${date}`,
      title: '写日报',
      status: daily.status,
      tone: daily.tone,
      done: daily.done,
      summary: dailyStatus === 'submitted'
        ? '今日日报已提交'
        : dailyStatus === 'draft' ? '今日日报草稿已保存，请提交' : '每天填写今日工作日报',
      meta: '每日固定待办',
      dueDate: date,
    })
  }
  for (const reminder of weeklyReportRemindersForDate(date, holidays)) {
    const weekly = statusFields(weeklyStatuses.get(reminder.weekStart))
    items.push({
      id: `weekly-report:${reminder.weekStart}`,
      title: '写周报',
      status: weekly.status,
      tone: weekly.tone,
      done: weekly.done,
      summary: reminder.shifted
        ? `本周周报（${reminder.weekStart} 至 ${reminder.weekEnd}）因节假日提前提醒`
        : `本周周报（${reminder.weekStart} 至 ${reminder.weekEnd}）`,
      meta: reminder.shifted ? '节假日提前提醒' : '每周五固定待办',
      dueDate: date,
    })
  }
  return items
}
