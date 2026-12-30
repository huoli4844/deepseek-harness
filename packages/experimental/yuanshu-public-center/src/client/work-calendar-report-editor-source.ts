/**
 * 工作日历中日报与周报的详情读取与人工保存数据层。
 *
 * 复用平台共享日报、周报接口，不依赖 React；失败保留调用方输入，不伪造成功回执。
 */
import {
  loadCalendarDailyReport,
  loadWeekly,
  saveCalendarDailyReport,
  saveWeekly,
  submitWeekly,
  type DailyCalendarReport,
  type DailyReportDraft,
  type WeeklySnapshot,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 日报详情记录。 */
export type DailyReportRecord = DailyCalendarReport

/** 周报可编辑草稿字段。 */
export interface WeeklyReportDraft {
  readonly progress_summary: string
  readonly completed_work: string
  readonly planned_work: string
  readonly issues_and_risks: string
  readonly need_support: string
}

/** 周报详情记录。 */
export interface WeeklyReportRecord {
  readonly weekStart: string
  readonly periodStart: string
  readonly periodEnd: string
  readonly status: 'draft' | 'submitted'
  readonly submittedAt: string | undefined
  readonly draft: WeeklyReportDraft
}

/** 工作日历报告详情与保存数据源。 */
export interface WorkCalendarReportEditorSource {
  loadDaily(date: string, signal: AbortSignal): Promise<DailyReportRecord | null>
  saveDaily(date: string, record: DailyReportRecord | null, draft: DailyReportDraft,
    status: 'draft' | 'submitted', signal: AbortSignal): Promise<DailyReportRecord>
  loadWeekly(weekStart: string, signal: AbortSignal): Promise<WeeklyReportRecord | null>
  saveWeekly(weekStart: string, draft: WeeklyReportDraft,
    status: 'draft' | 'submitted', signal: AbortSignal): Promise<WeeklyReportRecord>
}

function toWeeklyRecord(weekStart: string, snapshot: WeeklySnapshot): WeeklyReportRecord | null {
  const report = snapshot.report
  if (report === undefined) return null
  return {
    weekStart,
    periodStart: report.period_start,
    periodEnd: report.period_end,
    status: report.status,
    submittedAt: report.submitted_at,
    draft: {
      progress_summary: report.progress_summary,
      completed_work: report.completed_work,
      planned_work: report.planned_work,
      issues_and_risks: report.issues_and_risks,
      need_support: report.need_support,
    },
  }
}

function requestId(): string {
  const hex = '0123456789abcdef'
  const part = (length: number) => Array.from({ length }, () => hex[Math.floor(Math.random() * 16)]).join('')
  return `${part(8)}-${part(4)}-4${part(3)}-a${part(3)}-${part(12)}`
}

/**
 * 创建工作日历报告详情与保存线上数据源。
 * @returns 日报与周报读取、保存实现。
 */
export function createLiveWorkCalendarReportEditorSource(): WorkCalendarReportEditorSource {
  return {
    async loadDaily(date, signal) {
      return loadCalendarDailyReport(date, signal)
    },
    async saveDaily(date, record, draft, status, signal) {
      return saveCalendarDailyReport(date, {
        draft,
        evidenceRefs: record?.evidence_refs ?? [],
        expectedVersion: record?.version ?? 0,
        requestId: requestId(),
        status,
      }, signal)
    },
    async loadWeekly(weekStart, signal) {
      const snapshot = await loadWeekly(weekStart, signal)
      return toWeeklyRecord(weekStart, snapshot)
    },
    async saveWeekly(weekStart, draft, status, signal) {
      const saved = await saveWeekly(weekStart, draft, signal)
      const snapshot = status === 'submitted' ? await submitWeekly(weekStart, signal) : saved
      const record = toWeeklyRecord(weekStart, snapshot)
      if (record === null) throw new Error('Invalid weekly report receipt')
      return record
    },
  }
}
