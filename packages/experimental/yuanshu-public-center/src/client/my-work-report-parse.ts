/**
 * 我的工作工作记录解析：日报月历、日报详情与周报快照。
 *
 * 只做字段校验与缺省保留，不生成展示文案，也不把非法响应伪装成成功。
 */
import type { RawDailyReport, RawDailyReportDay, RawWeeklyReport } from './my-work-model.ts'
import { businessData, record, text } from './parse-utils.ts'

/** 读取可为 null 的正文文本；非字符串且非空值时视为非法。 */
function nullableText(value: unknown): string | undefined {
  if (value === null || value === undefined) return ''
  return typeof value === 'string' ? value : undefined
}

/**
 * 解析日报月历 `{ data: { month, days[] } }`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 月历日期与状态；响应结构非法时返回 undefined。
 */
export function parseDailyCalendar(body: unknown): { readonly month: string; readonly days: readonly RawDailyReportDay[] } | undefined {
  const data = record(businessData(body))
  if (data === undefined) return undefined
  const month = text(data.month)
  if (month === undefined || !/^\d{4}-\d{2}$/u.test(month) || !Array.isArray(data.days)) return undefined
  const days: RawDailyReportDay[] = []
  for (const entry of data.days) {
    const row = record(entry)
    const date = text(row?.work_date)
    const status = row?.status
    if (date === undefined || !/^\d{4}-\d{2}-\d{2}$/u.test(date) || date.slice(0, 7) !== month
      || (status !== 'draft' && status !== 'submitted')) return undefined
    days.push({ date, status })
  }
  return { month, days }
}

/**
 * 解析本人日报详情 `{ data: { report } }`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 日报正文；后台明确无记录时返回 null；结构非法返回 undefined。
 */
export function parseDailyReport(body: unknown): RawDailyReport | null | undefined {
  const data = record(businessData(body))
  if (data === undefined) return undefined
  if (data.report === null) return null
  const row = record(data.report)
  const workDate = text(row?.work_date)
  const status = row?.status
  if (row === undefined || workDate === undefined || (status !== 'draft' && status !== 'submitted')) return undefined
  const completedWork = nullableText(row.completed_work)
  const inProgressWork = nullableText(row.in_progress_work)
  const plannedWork = nullableText(row.planned_work)
  const issuesAndRisks = nullableText(row.issues_and_risks)
  const needSupport = nullableText(row.need_support)
  if ([completedWork, inProgressWork, plannedWork, issuesAndRisks, needSupport].some(value => value === undefined)) return undefined
  const submittedAt = text(row.submitted_at)
  return {
    workDate,
    status,
    completedWork: completedWork as string,
    inProgressWork: inProgressWork as string,
    plannedWork: plannedWork as string,
    issuesAndRisks: issuesAndRisks as string,
    needSupport: needSupport as string,
    ...(submittedAt === undefined ? {} : { submittedAt }),
  }
}

/**
 * 解析周报快照 `{ data: { report, labor } }`。
 * @param body - 已解析的 JSON 响应体。
 * @returns 周报正文；后台明确无记录时返回 null；结构非法返回 undefined。
 */
export function parseWeeklyReport(body: unknown): RawWeeklyReport | null | undefined {
  const data = record(businessData(body))
  if (data === undefined) return undefined
  if (data.report === null) return null
  const row = record(data.report)
  const status = row?.status
  if (row === undefined || (status !== 'draft' && status !== 'submitted')) return undefined
  const progressSummary = nullableText(row.progress_summary)
  const completedWork = nullableText(row.completed_work)
  const plannedWork = nullableText(row.planned_work)
  const issuesAndRisks = nullableText(row.issues_and_risks)
  const needSupport = nullableText(row.need_support)
  if ([progressSummary, completedWork, plannedWork, issuesAndRisks, needSupport].some(value => value === undefined)) return undefined
  const submittedAt = text(row.submitted_at)
  return {
    periodStart: text(row.period_start) ?? '',
    periodEnd: text(row.period_end) ?? '',
    status,
    progressSummary: progressSummary as string,
    completedWork: completedWork as string,
    plannedWork: plannedWork as string,
    issuesAndRisks: issuesAndRisks as string,
    needSupport: needSupport as string,
    ...(submittedAt === undefined ? {} : { submittedAt }),
  }
}
