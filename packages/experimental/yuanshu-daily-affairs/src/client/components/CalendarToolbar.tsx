/** 工作日历头部工具栏：月份切换、年月选择入口与新建日程。 */
import {
  IconChevronLeftOutlineRegular,
  IconChevronRightOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from '../public-center.module.css'

/** 工作日历工具栏属性。 */
export interface CalendarToolbarProps {
  readonly year: number
  readonly month: number
  readonly onPreviousMonth: () => void
  readonly onNextMonth: () => void
  readonly onOpenYearPicker: () => void
  readonly onOpenMonthPicker: () => void
  readonly onToday: () => void
  readonly onAddSchedule: () => void
}

/**
 * 渲染工作日历工具栏。
 * @param props - 当前年月与月份切换、年月选择、新建日程回调。
 * @returns 工作日历工具栏元素。
 */
export function CalendarToolbar({
  year,
  month,
  onPreviousMonth,
  onNextMonth,
  onOpenYearPicker,
  onOpenMonthPicker,
  onToday,
  onAddSchedule,
}: CalendarToolbarProps) {
  return (
    <div className={css.calendarToolbar}>
      <div className={css.calendarNav}>
        <button type="button" className={css.calendarNavIconButton} aria-label="上月" onClick={onPreviousMonth}>
          <IconChevronLeftOutlineRegular size={14} />
        </button>
        <h2 className={css.calendarTitle} aria-label={`${year} 年 ${month} 月`}>
          <button type="button" className={css.calendarTitleButton} aria-haspopup="dialog"
            onClick={onOpenYearPicker}>
            {year} 年
          </button>
          <button type="button" className={css.calendarTitleButton} aria-haspopup="dialog"
            onClick={onOpenMonthPicker}>
            {month} 月
          </button>
        </h2>
        <button type="button" className={css.calendarNavIconButton} aria-label="下月" onClick={onNextMonth}>
          <IconChevronRightOutlineRegular size={14} />
        </button>
        <button type="button" className={css.calendarNavButton} onClick={onToday}>今天</button>
      </div>
      <button type="button" className={css.actionButton} onClick={onAddSchedule}>新建日程</button>
    </div>
  )
}
