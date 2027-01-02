/**
 * 我的工作工作记录视图模型：把日报与周报快照整理为摘要卡片。
 *
 * 纯函数，不依赖 React、网络或展示组件；缺失字段保持占位，不补造内容。
 */
import type { LoadedSectionState } from './model.ts'
import type { MyWorkSnapshot } from './my-work-model.ts'
import { sectionOf } from './viewmodel-utils.ts'

/** 日报或周报正文块。 */
export interface ReportSectionModel {
  readonly label: string
  readonly text: string
}

/** 日报或周报展示模型。 */
export interface MyWorkReportModel {
  readonly state: LoadedSectionState
  readonly title: string
  readonly period: string
  readonly status: string | undefined
  readonly statusTone: 'submitted' | 'draft' | 'missing' | 'unknown'
  readonly submittedAt: string | undefined
  readonly sections: readonly ReportSectionModel[]
  readonly emptyText: string | undefined
  readonly meta: string | undefined
}

/** 格式化后台提交时间；无法解析时保留原文。 */
function formatReportTime(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return value
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'short',
  }).format(new Date(timestamp))
}

/** 按日期偏移计算周报周期结束日。 */
function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

/** 过滤空正文并生成报告内容块。 */
function reportSections(entries: readonly (readonly [string, string])[]): readonly ReportSectionModel[] {
  return entries.map(([label, text]) => ({ label, text: text.trim() })).filter(section => section.text !== '')
}

function emptyReport(title: string, state: LoadedSectionState): MyWorkReportModel {
  return {
    state, title, period: '', status: undefined, statusTone: 'unknown',
    submittedAt: undefined, sections: [], emptyText: undefined, meta: undefined,
  }
}

/** 构造日报展示模型。 */
function buildDailyReport(snapshot: MyWorkSnapshot): MyWorkReportModel {
  if (snapshot.dailyReport.state !== 'ready') return emptyReport('我的日报', sectionOf(snapshot.dailyReport))
  const { today, days, report } = snapshot.dailyReport.data
  const meta = days.length === 0 ? '近两月暂无已保存日报' : `近两月已保存 ${days.length} 天`
  if (report === null) {
    return {
      state: 'ready', title: '我的日报', period: `今日 ${today}`, status: '未填写', statusTone: 'missing',
      submittedAt: undefined, sections: [],
      emptyText: days.length === 0 ? '近两月暂无已保存的日报记录。' : '未读取到最近一份日报详情，请稍后刷新重试。',
      meta,
    }
  }
  const sections = reportSections([
    ['今日完成', report.completedWork], ['进行中工作', report.inProgressWork],
    ['明日计划', report.plannedWork], ['问题与风险', report.issuesAndRisks], ['需要支持', report.needSupport],
  ])
  return {
    state: 'ready', title: '我的日报', period: `最近日报 ${report.workDate}`,
    status: report.status === 'submitted' ? '已提交' : '草稿', statusTone: report.status,
    submittedAt: formatReportTime(report.submittedAt), sections,
    emptyText: sections.length === 0 ? '日报已保存，但正文内容为空。' : undefined, meta,
  }
}

/** 构造周报展示模型。 */
function buildWeeklyReport(snapshot: MyWorkSnapshot): MyWorkReportModel {
  if (snapshot.weeklyReport.state !== 'ready') return emptyReport('我的周报', sectionOf(snapshot.weeklyReport))
  const { currentWeekStart, weeks } = snapshot.weeklyReport.data
  const current = weeks.find(week => week.weekStart === currentWeekStart)
  const found = current !== undefined && current.report !== null ? current : weeks.find(week => week.report !== null)
  if (found === undefined || found.report === null) {
    return {
      state: 'ready', title: '我的周报',
      period: `本周 ${currentWeekStart} 至 ${addDays(currentWeekStart, 6)}`,
      status: '未填写', statusTone: 'missing', submittedAt: undefined, sections: [],
      emptyText: '本周及上一周暂无已保存的周报记录。', meta: '已检查本周与上一周',
    }
  }
  const report = found.report
  const periodStart = report.periodStart === '' ? found.weekStart : report.periodStart
  const periodEnd = report.periodEnd === '' ? addDays(found.weekStart, 6) : report.periodEnd
  const sections = reportSections([
    ['进展摘要', report.progressSummary], ['已完成工作', report.completedWork],
    ['计划工作', report.plannedWork], ['问题与风险', report.issuesAndRisks], ['需要支持', report.needSupport],
  ])
  return {
    state: 'ready', title: '我的周报',
    period: found.weekStart === currentWeekStart
      ? `本周 ${periodStart} 至 ${periodEnd}` : `最近周报 ${periodStart} 至 ${periodEnd}`,
    status: report.status === 'submitted' ? '已提交' : '草稿', statusTone: report.status,
    submittedAt: formatReportTime(report.submittedAt), sections,
    emptyText: sections.length === 0 ? '周报已保存，但正文内容为空。' : undefined,
    meta: '已检查本周与上一周',
  }
}

/**
 * 构造我的日报与我的周报展示模型。
 * @param snapshot - 我的工作原始快照。
 * @returns 日报与周报摘要模型。
 */
export function buildMyWorkReports(snapshot: MyWorkSnapshot): {
  readonly dailyReport: MyWorkReportModel
  readonly weeklyReport: MyWorkReportModel
} {
  return { dailyReport: buildDailyReport(snapshot), weeklyReport: buildWeeklyReport(snapshot) }
}
