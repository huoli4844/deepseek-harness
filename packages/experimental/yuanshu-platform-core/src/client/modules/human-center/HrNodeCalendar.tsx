/** 人力工作台节点日历展示：按周展示未来 30 天日期格与节点清单，点击可进入对应单据台账。 */
import type { HrNodeCalendarEvent, HrNodeCalendarModel } from './hr-node-calendar-viewmodel.ts'
import type { HrTabId } from './hr-resource-model.ts'
import css from './human-workbench.module.css'

const MAX_CHIPS_PER_DAY = 2

function openEvent(event: HrNodeCalendarEvent,
  onOpen?: (tab: HrTabId, resource: string | undefined) => void,
  onOpenRecord?: (resource: string, keyword?: string) => void): void {
  if (onOpenRecord !== undefined && event.keyword !== '') onOpenRecord(event.resource, event.keyword)
  else onOpen?.(event.tab, event.resource)
}

/**
 * 渲染未来 30 天节点日历与节点清单。
 * @param props - 日历模型、读取状态与台账跳转回调。
 * @returns 节点日历区块。
 */
export function HrNodeCalendar({ model, pending, readyResources, onOpen, onOpenRecord }: {
  readonly model: HrNodeCalendarModel
  readonly pending: boolean
  readonly readyResources: number
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
  readonly onOpenRecord?: ((resource: string, keyword?: string) => void) | undefined
}) {
  const disabled = onOpen === undefined && onOpenRecord === undefined
  const gridRows = model.weeks.flat()
  return <section className={css.panel} aria-label="节点日历">
    <header className={css.panelHeader}>
      <div>
        <h2>节点日历</h2>
        <span>{`未来 30 天 · ${model.rangeLabel} · 来自合同、试用、入职、面试与离职单据`}</span>
      </div>
      {readyResources > 0 && <span>{model.total > 0 ? `共 ${String(model.total)} 个节点` : '暂无节点'}</span>}
    </header>
    {readyResources === 0 && pending && <p className={css.message} role="status">正在读取节点日历…</p>}
    {readyResources === 0 && !pending && <p className={css.message}>节点日历读取失败，请稍后重试。</p>}
    {readyResources > 0 && model.total === 0 && <p className={css.message}>未来 30 天内暂无关键节点。</p>}
    {readyResources > 0 && model.total > 0 && <>
      <div className={css.calendarGrid} role="grid" aria-label="未来 30 天节点日历">
        {model.weekdays.map(weekday => <span key={weekday} className={css.weekday} role="columnheader">{weekday}</span>)}
        {gridRows.map(day => <div key={day.date} className={css.day} role="gridcell" aria-label={day.date}
          data-muted={!day.inHorizon || undefined} data-today={day.isToday || undefined}>
          <span className={css.dayNumber}>{day.day}</span>
          {day.events.length > 0 && <div className={css.dayEvents}>
            {day.events.slice(0, MAX_CHIPS_PER_DAY).map(event => <button type="button" key={event.key}
              className={css.eventChip} data-kind={event.kind} title={`${event.kindLabel} · ${event.title}`}
              disabled={disabled}
              onClick={() => { openEvent(event, onOpen, onOpenRecord) }}>
              {`${event.kindLabel} ${event.title}`}
            </button>)}
            {day.events.length > MAX_CHIPS_PER_DAY
              && <span className={css.eventMore}>{`+${String(day.events.length - MAX_CHIPS_PER_DAY)}`}</span>}
          </div>}
        </div>)}
      </div>
      {model.total > 0 && <ul className={css.calendarList}>
        {model.events.map(event => <li key={event.key} className={css.calendarItem}>
          <span className={css.calendarDate}>{event.date.slice(5)}</span>
          <span className={css.calendarKind}>{event.kindLabel}</span>
          <span className={css.calendarText}>
            <span className={css.calendarTitle}>{event.title}</span>
            <span className={css.calendarDetail}>{event.detail === '' ? event.date : event.detail}</span>
          </span>
          <button type="button" className={css.eventAction} aria-label={`查看节点 ${event.title}`}
            disabled={disabled} onClick={() => { openEvent(event, onOpen, onOpenRecord) }}>查看</button>
        </li>)}
      </ul>}
    </>}
  </section>
}
