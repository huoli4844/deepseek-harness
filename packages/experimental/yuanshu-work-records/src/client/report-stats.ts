/** 报告日历月度统计：把已加载的周/日状态聚合为总览卡片，缺失时按占位展示，不推算未返回数据。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ReportOverviewStat } from './ReportOverview.tsx'

const PLACEHOLDER = '— — —'
type StatsState = 'loading' | 'error' | 'ready'

interface ReportStatCounts {
  readonly submitted: number
  readonly draft: number
  readonly missing: number
}

function stateHint(state: StatsState, t: WorkbenchT): string | undefined {
  if (state === 'loading') return t('registration.loading')
  if (state === 'error') return t('registration.loadError')
  return undefined
}

function stats(
  state: StatsState,
  counts: ReportStatCounts,
  totalLabel: string,
  totalValue: string,
  totalHint: string,
  totalKey: string,
  t: WorkbenchT,
): readonly ReportOverviewStat[] {
  const hint = stateHint(state, t)
  const value = (count: number) => state === 'ready' ? String(count) : PLACEHOLDER
  return [
    { key: 'submitted', label: t('registration.submitted'), value: value(counts.submitted), hint, tone: 'success' },
    { key: 'draft', label: t('registration.draft'), value: value(counts.draft), hint, tone: 'warn' },
    { key: 'missing', label: t('weekly.statusMissing'), value: value(counts.missing), hint, tone: 'neutral' },
    { key: totalKey, label: totalLabel, value: totalValue, hint: totalHint, tone: 'accent' },
  ]
}

/**
 * 构造周报月度统计卡。
 * @param input - 月度周数、各状态周数与加载状态。
 * @returns 四张统计卡展示数据。
 */
export function weeklyReportStats(input: {
  readonly state: StatsState
  readonly totalWeeks: number
  readonly counts: ReportStatCounts
  readonly monthLabel: string
  readonly t: WorkbenchT
}): readonly ReportOverviewStat[] {
  return stats(input.state, input.counts, input.t('reportCalendar.weeksInMonth'),
    String(input.totalWeeks), input.monthLabel, 'total', input.t)
}

/**
 * 构造日报月度统计卡。
 * @param input - 月度天数、各状态天数与加载状态。
 * @returns 四张统计卡展示数据。
 */
export function dailyReportStats(input: {
  readonly state: StatsState
  readonly totalDays: number
  readonly counts: ReportStatCounts
  readonly monthLabel: string
  readonly t: WorkbenchT
}): readonly ReportOverviewStat[] {
  return stats(input.state, input.counts, input.t('reportCalendar.daysInMonth'),
    String(input.totalDays), input.monthLabel, 'total', input.t)
}
