/**
 * 工作台日程右侧栏：展示选中事项详情、今日安排与近期事项。
 *
 * 纯展示组件，不请求数据、不持有状态；点击条目通过回调交给容器切换选中项。
 */
import type { WorkbenchCalendarAgendaView, WorkbenchCalendarEntryView } from '../viewmodel.ts'
import css from './workbench-calendar.module.css'

/** 右侧栏属性。 */
export interface WorkbenchCalendarSideColumnProps {
  readonly agenda: WorkbenchCalendarAgendaView
  readonly onSelectEntry: (key: string | undefined) => void
}

/** 拼接条目非占位字段作为摘要，不补造缺失值。 */
function summaryOf(entry: WorkbenchCalendarEntryView): string {
  const values = entry.fields.map(field => field.value).filter(value => value !== '— — —')
  return values.length === 0 ? entry.dateText : values.join(' · ')
}

/** 选中事项详情：字段来自视图模型，办理提示只说明来源，不提供写操作。 */
function DetailPanel({ entry, onSelectEntry }: {
  readonly entry: WorkbenchCalendarEntryView
  readonly onSelectEntry: (key: string | undefined) => void
}) {
  return (
    <aside className={css.sidePanel} aria-label="事项详情">
      <header className={css.detailHead}>
        <div className={css.detailTitleRow}>
          <h3 className={css.detailTitle}>{entry.title}</h3>
          <span className={css.tag} data-tone={entry.tone}>{entry.kindLabel}</span>
        </div>
        <p className={css.detailMeta}>{entry.dateText} · {entry.sourceText}</p>
      </header>
      <dl className={css.fieldsGrid}>
        {entry.fields.map(field => (
          <div key={field.label}>
            <dt>{field.label}</dt>
            <dd>{field.value}</dd>
          </div>
        ))}
      </dl>
      <div className={css.detailActions}>
        <button type="button" className={css.ghostButton} onClick={() => { onSelectEntry(entry.key) }}>返回今日安排</button>
      </div>
    </aside>
  )
}

/** 今日安排列表：无条目时显示真实空态。 */
function TodayPanel({ todayIso, entries, onSelectEntry }: {
  readonly todayIso: string
  readonly entries: readonly WorkbenchCalendarEntryView[]
  readonly onSelectEntry: (key: string | undefined) => void
}) {
  return (
    <section className={css.sidePanel} aria-label="今日安排">
      <header className={css.panelHead}>
        <h3 className={css.panelTitle}>今日安排</h3>
        <span className={css.count}>{todayIso}</span>
      </header>
      {entries.length === 0
        ? <p className={css.empty}>今天没有授权范围内的日程。</p>
        : (
          <ul className={css.agendaList}>
            {entries.map(entry => (
              <li key={entry.key}>
                <button type="button" className={css.agendaRow} onClick={() => { onSelectEntry(entry.key) }}>
                  <span className={css.agendaDate}>{entry.dateText.slice(5)}</span>
                  <span className={css.agendaMain}>
                    <strong>{entry.title}</strong>
                    <small>{entry.kindLabel} · {summaryOf(entry)}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
    </section>
  )
}

/** 近期事项列表：按确认日期升序展示今日之后的条目。 */
function UpcomingPanel({ entries, onSelectEntry }: {
  readonly entries: readonly WorkbenchCalendarEntryView[]
  readonly onSelectEntry: (key: string | undefined) => void
}) {
  return (
    <section className={css.sidePanel} aria-label="近期事项">
      <header className={css.panelHead}>
        <h3 className={css.panelTitle}>近期事项</h3>
        <span className={css.count}>{entries.length} 项</span>
      </header>
      {entries.length === 0
        ? <p className={css.empty}>暂无近期事项。</p>
        : (
          <ul className={css.agendaList}>
            {entries.map(entry => (
              <li key={entry.key}>
                <button type="button" className={css.agendaRow} onClick={() => { onSelectEntry(entry.key) }}>
                  <span className={css.agendaDate}>{entry.dateText.slice(5)}</span>
                  <span className={css.agendaMain}>
                    <strong>{entry.title}</strong>
                    <small>{summaryOf(entry)}</small>
                  </span>
                  <span className={css.tag} data-tone={entry.tone}>{entry.kindLabel}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
    </section>
  )
}

/**
 * 渲染工作台日程右侧栏。
 * @param props - 月历展示模型与选中回调。
 * @returns 选中详情或今日安排，以及近期事项面板。
 */
export function WorkbenchCalendarSideColumn({ agenda, onSelectEntry }: WorkbenchCalendarSideColumnProps) {
  return (
    <div className={css.sideColumn}>
      {agenda.selected === undefined
        ? <TodayPanel todayIso={agenda.todayIso} entries={agenda.todayEntries} onSelectEntry={onSelectEntry} />
        : <DetailPanel entry={agenda.selected} onSelectEntry={onSelectEntry} />}
      <UpcomingPanel entries={agenda.upcomingEntries} onSelectEntry={onSelectEntry} />
    </div>
  )
}
