/**
 * 工作台日程月历：月网格、来源色调图例、日期待确认条目与右侧详情栏。
 *
 * 纯展示组件，只渲染视图模型给出的日期格与条目，不计算日期或数量。
 */
import type { WorkbenchCalendarAgendaView, WorkbenchCalendarEntryView } from '../viewmodel.ts'
import { WorkbenchCalendarSideColumn } from './WorkbenchCalendarSidePanels.tsx'
import css from './workbench-calendar.module.css'

/** 周一开头的星期标题。 */
const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'] as const

/** 单元格内最多直接显示的条目数，其余以数量提示。 */
const MAX_CELL_ENTRIES = 3

/** 月历展示属性。 */
export interface WorkbenchCalendarMonthProps {
  readonly agenda: WorkbenchCalendarAgendaView
  readonly selectedKey: string | undefined
  readonly hint: string
  readonly onSelectEntry: (key: string | undefined) => void
}

/** 渲染单条事项按钮，选中项加轮廓标记。 */
function EventChip({ entry, selectedKey, onSelectEntry }: {
  readonly entry: WorkbenchCalendarEntryView
  readonly selectedKey: string | undefined
  readonly onSelectEntry: (key: string | undefined) => void
}) {
  return (
    <button
      type="button"
      className={css.chip}
      data-tone={entry.tone}
      data-selected={entry.key === selectedKey ? 'true' : undefined}
      title={`${entry.kindLabel} · ${entry.title}`}
      onClick={() => { onSelectEntry(entry.key) }}
    >
      {entry.title}
    </button>
  )
}

/**
 * 渲染工作台日程月历视图。
 * @param props - 月历展示模型、选中项与选中回调。
 * @returns 左侧月历网格与右侧详情栏。
 */
export function WorkbenchCalendarMonth({ agenda, selectedKey, hint, onSelectEntry }: WorkbenchCalendarMonthProps) {
  const month = agenda.month
  return (
    <div className={css.calendarLayout}>
      <section className={css.calendarPanel} aria-label="工作日历">
        <div className={css.calendarDow} aria-hidden="true">
          {WEEKDAY_LABELS.map(label => <span key={label}>{label}</span>)}
        </div>
        <div className={css.calendarGrid} role="grid" aria-label={month.title}>
          {month.cells.map((cell, index) => cell === null
            ? <div key={`pad-${index}`} className={`${css.calendarCell} ${css.calendarPad}`} aria-hidden="true" />
            : (
              <div key={cell.iso} className={css.calendarCell} role="gridcell" data-today={cell.isToday ? 'true' : undefined}>
                <div className={css.calendarDate}>
                  <span>{cell.day}</span>
                  {cell.isToday && <span className={css.todayLabel}>今天</span>}
                </div>
                <div className={css.chipList}>
                  {cell.entries.slice(0, MAX_CELL_ENTRIES).map(entry => (
                    <EventChip key={entry.key} entry={entry} selectedKey={selectedKey} onSelectEntry={onSelectEntry} />
                  ))}
                  {cell.entries.length > MAX_CELL_ENTRIES && (
                    <span className={css.more}>+{cell.entries.length - MAX_CELL_ENTRIES} 项</span>
                  )}
                </div>
              </div>
            ))}
        </div>
        <div className={css.legend} role="note" aria-label="日历图例">
          <span><i className={css.legendDot} data-tone="danger" aria-hidden="true" />风险</span>
          <span><i className={css.legendDot} data-tone="warn" aria-hidden="true" />任务截止</span>
          <span><i className={css.legendDot} data-tone="accent" aria-hidden="true" />里程碑</span>
          <span className={css.legendHint}>{hint}</span>
        </div>
        {agenda.undatedEntries.length > 0 && (
          <section className={css.undated} aria-label="日期待确认">
            <div className={css.undatedHead}>
              <h3 className={css.undatedTitle}>日期待确认</h3>
              <span className={css.count}>{agenda.undatedEntries.length} 项</span>
            </div>
            <ul className={css.undatedList}>
              {agenda.undatedEntries.map(entry => (
                <li key={entry.key}>
                  <EventChip entry={entry} selectedKey={selectedKey} onSelectEntry={onSelectEntry} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </section>
      <WorkbenchCalendarSideColumn agenda={agenda} onSelectEntry={onSelectEntry} />
    </div>
  )
}
