/** 工时填报视图纯函数：月份范围、记录排序与月度统计，不依赖 React 或网络。 */
import type { LaborRecord, WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ReportOverviewStat } from './ReportOverview.tsx'

/** 工时月度加载状态。 */
export type LaborLoadState = 'loading' | 'error' | 'ready'

const PLACEHOLDER = '— — —'

/** 某月首尾日期范围。 */
export interface LaborMonthRange {
  readonly from: string
  readonly to: string
}

/**
 * 计算月份起止日期；格式无效时返回 undefined。
 * @param month - `YYYY-MM` 月份字符串。
 * @returns 起止日期。
 */
export function laborMonthRange(month: string): LaborMonthRange | undefined {
  const match = /^(\d{4})-(\d{2})$/u.exec(month)
  if (match === null) return undefined
  const year = Number(match[1])
  const monthNumber = Number(match[2])
  if (monthNumber < 1 || monthNumber > 12) return undefined
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate()
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` }
}

/**
 * 格式化月份标题。
 * @param month - `YYYY-MM` 月份字符串。
 * @param t - 文案函数。
 * @returns 中文月份标题。
 */
export function laborMonthLabel(month: string, t: WorkbenchT): string {
  return t('weekly.monthLabel', { year: month.slice(0, 4), month: String(Number(month.slice(5))) })
}

/**
 * 按项目筛选并按日期倒序排列工时记录。
 * @param records - 当月记录。
 * @param projectFilter - 项目编码；空串表示全部项目。
 * @param projectCodeById - 项目标识到编码的映射。
 * @returns 排序后的记录。
 */
export function sortLaborRecords(
  records: readonly LaborRecord[], projectFilter: string, projectCodeById: ReadonlyMap<number, string>,
): readonly LaborRecord[] {
  return [...records]
    .filter(record => projectFilter === '' || projectCodeById.get(record.project_id) === projectFilter)
    .sort((left, right) => (right.work_date ?? '').localeCompare(left.work_date ?? '') || right.id - left.id)
}

/** 单个工作日的工时汇总。 */
export interface LaborDayGroup {
  readonly date: string
  readonly records: readonly LaborRecord[]
  readonly totalHours: number
  readonly projectCount: number
}

/**
 * 按工作日期分组并对每日工时和项目数求和。
 * @param records - 已筛选的工时记录。
 * @returns 按日期倒序排列的每日分组。
 */
export function groupLaborRecords(records: readonly LaborRecord[]): readonly LaborDayGroup[] {
  const groups = new Map<string, LaborRecord[]>()
  for (const record of records) {
    const date = record.work_date ?? ''
    const rows = groups.get(date)
    if (rows === undefined) groups.set(date, [record])
    else rows.push(record)
  }
  return [...groups.entries()]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([date, rows]) => ({
      date,
      records: rows,
      totalHours: rows.reduce((sum, row) => sum + (Number(row.hours) || 0), 0),
      projectCount: new Set(rows.map(row => row.project_id)).size,
    }))
}

/**
 * 去掉多余小数位展示工时数值。
 * @param value - 后台返回的小时数字字符串。
 * @returns 展示文本。
 */
export function formatLaborHours(value: string): string {
  const number = Number(value)
  return Number.isFinite(number) ? String(Math.round(number * 100) / 100) : value
}

/**
 * 构造工时月度统计卡。
 * @param state - 月度加载状态。
 * @param records - 已筛选的当月记录。
 * @param monthLabel - 月份标题。
 * @param t - 文案函数。
 * @returns 四张统计卡展示数据。
 */
export function laborReportStats(
  state: LaborLoadState, records: readonly LaborRecord[], monthLabel: string, t: WorkbenchT,
): readonly ReportOverviewStat[] {
  const hint = state === 'loading' ? t('registration.loading') : state === 'error' ? t('registration.loadError') : undefined
  const value = (text: string): string => state === 'ready' ? text : PLACEHOLDER
  const totalHours = records.reduce((sum, record) => sum + (Number(record.hours) || 0), 0)
  const days = new Set(records.flatMap(record => record.work_date ? [record.work_date] : [])).size
  const projects = new Set(records.map(record => record.project_id)).size
  return [
    { key: 'total-hours', label: t('laborReport.totalHours'), value: value(t('labor.hourValue', { hours: totalHours.toFixed(2) })),
      hint: hint ?? monthLabel, tone: 'accent' },
    { key: 'records', label: t('laborReport.recordsCount'), value: value(String(records.length)), hint, tone: 'neutral' },
    { key: 'days', label: t('laborReport.daysFilled'), value: value(String(days)), hint, tone: 'success' },
    { key: 'projects', label: t('laborReport.projectsUsed'), value: value(String(projects)), hint, tone: 'neutral' },
  ]
}
