/**
 * 工作日历月网格：渲染日期格、日报周报状态徽标与工作台截止事项。
 *
 * 纯展示组件；日报/周报徽标可直接点击打开对应报告详情或新建弹窗。
 */
import type { HolidayDayKind } from '../work-calendar-holidays.ts'
import type { CalendarReportStatus } from '../work-calendar-report-source.ts'
import css from '../public-center.module.css'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'] as const

function statusLabel(status: CalendarReportStatus): string {
  return status === 'submitted' ? '已提交' : status === 'draft' ? '草稿' : '未提交'
}

function actionLabel(kind: '日报' | '周报', status: CalendarReportStatus): string {
  if (status === 'submitted') return `点击查看${kind}内容`
  if (status === 'draft') return `点击查看或编辑${kind}`
  return `点击新建${kind}`
}

/** 月网格展示属性。 */
export interface WorkCalendarGridProps {
  readonly year: number
  readonly month: number
  readonly cells: readonly { readonly iso: string; readonly day: number; readonly inMonth: boolean }[]
  readonly todayIso: string
  readonly selectedIso: string
  readonly entriesByDate: ReadonlyMap<string, readonly { readonly key: string; readonly title: string; readonly tone: string }[]>
  readonly dailyStatus: (iso: string) => CalendarReportStatus | undefined
  readonly weeklyStatus: (iso: string) => CalendarReportStatus | undefined
  readonly holidayKind?: ((iso: string) => HolidayDayKind | undefined) | undefined
  readonly onSelectDate: (iso: string) => void
  readonly onOpenDaily: (iso: string) => void
  readonly onOpenWeekly: (weekStart: string) => void
}

/**
 * 渲染工作日历月网格与图例。
 * @param props - 可见月份、日期格、状态与点击回调。
 * @returns 月历面板元素。
 */
export function WorkCalendarGrid({
  year, month, cells, todayIso, selectedIso, entriesByDate,
  dailyStatus, weeklyStatus, holidayKind, onSelectDate, onOpenDaily, onOpenWeekly,
}: WorkCalendarGridProps) {
  return (
    <section className={css.calendarPanel} aria-label="工作日历">
      <div className={css.calendarDow} aria-hidden="true">
        {WEEKDAYS.map(label => <span key={label}>{label}</span>)}
      </div>
      <div className={css.calendarGrid} role="grid" aria-label={`${year}年${month}月`}>
        {cells.map((cell) => {
          const dayEntries = entriesByDate.get(cell.iso) ?? []
          const state = cell.iso === todayIso ? 'today' : cell.iso === selectedIso ? 'selected' : undefined
          const dayStatus = dailyStatus(cell.iso)
          const weekStatus = weeklyStatus(cell.iso)
          const holiday = holidayKind?.(cell.iso)
          return (
            <div key={cell.iso} role="gridcell" tabIndex={0} className={css.calendarCell}
              data-outside={cell.inMonth ? undefined : 'true'} data-state={state}
              data-holiday={holiday}
              onClick={() => { onSelectDate(cell.iso) }}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return
                if (event.key !== 'Enter' && event.key !== ' ') return
                event.preventDefault()
                onSelectDate(cell.iso)
              }}>
              <span className={css.calendarDate}>
                <span className={css.calendarDateMain}>
                  <span>{cell.day}</span>
                  {holiday !== undefined && (
                    <small className={css.calendarHolidayTag} data-kind={holiday}
                      title={holiday === 'rest' ? '法定节假日休息' : '调休补班工作日'}>
                      {holiday === 'rest' ? '休' : '班'}
                    </small>
                  )}
                </span>
                {cell.iso === todayIso && <small className={css.calendarTodayLabel}>今天</small>}
              </span>
              {dayStatus !== undefined && (
                <button type="button" className={css.calendarReportBadge} data-report={dayStatus}
                  title={actionLabel('日报', dayStatus)}
                  onClick={(event) => { event.stopPropagation(); onOpenDaily(cell.iso) }}>
                  日报 {statusLabel(dayStatus)}
                </button>
              )}
              {weekStatus !== undefined && (
                <button type="button" className={css.calendarReportBadge} data-kind="weekly" data-report={weekStatus}
                  title={actionLabel('周报', weekStatus)}
                  onClick={(event) => { event.stopPropagation(); onOpenWeekly(cell.iso) }}>
                  周报 {statusLabel(weekStatus)}
                </button>
              )}
              <span className={css.calendarChips}>
                {dayEntries.slice(0, 3).map(entry => (
                  <span key={entry.key} className={css.calendarChip} data-tone={entry.tone}>{entry.title}</span>
                ))}
                {dayEntries.length > 3 && <span className={css.calendarMore}>+{dayEntries.length - 3} 项</span>}
              </span>
            </div>
          )
        })}
      </div>
      <div className={css.calendarLegend} aria-label="日历图例">
        <span><i data-tone="event" />个人日程</span>
        <span><i data-tone="warn" />待办 / 任务截止</span>
        <span><i data-tone="danger" />风险截止</span>
        <span><i data-tone="accent" />里程碑</span>
        <span><i data-tone="holiday" />节假日休</span>
        <span><i data-tone="workday" />调休班</span>
        <span className={css.calendarLegendHint}>日报 / 周报：已提交 · 草稿 · 未提交</span>
      </div>
    </section>
  )
}
