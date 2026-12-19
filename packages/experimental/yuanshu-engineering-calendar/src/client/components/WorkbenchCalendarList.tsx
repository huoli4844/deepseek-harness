/**
 * 工作台日程列表视图：按月份与日期待确认分组展示只读条目。
 *
 * 纯展示组件，不请求数据、不持有状态；分组与字段均由视图模型给出。
 */
import type { WorkbenchCalendarEntryView, WorkbenchCalendarModel } from '../viewmodel.ts'
import css from './workbench-calendar.module.css'

/** 列表视图属性。 */
export interface WorkbenchCalendarListProps {
  readonly model: WorkbenchCalendarModel
}

/** 渲染单条只读条目。 */
function Entry({ entry }: { readonly entry: WorkbenchCalendarEntryView }) {
  return (
    <li className={css.entry} data-kind={entry.kind}>
      <div className={css.entryHead}>
        <span className={css.entryTitle}>{entry.title}</span>
        <span className={css.tag} data-kind={entry.kind} data-tone={entry.tone}>{entry.kindLabel}</span>
        <span className={css.tag}>{entry.dateText}</span>
      </div>
      <p className={css.meta}>
        {entry.fields.map(field => (
          <span key={field.label}>{field.label}：{field.value}</span>
        ))}
      </p>
      <p className={css.source}>{entry.sourceText}</p>
    </li>
  )
}

/**
 * 渲染工作台日程列表视图。
 * @param props - 分组后的工作台日程模型。
 * @returns 按月分组的只读列表。
 */
export function WorkbenchCalendarList({ model }: WorkbenchCalendarListProps) {
  return (
    <div className={css.scroll}>
      {model.groups.map(group => (
        <section key={group.key} className={css.group} aria-label={group.label}>
          <h3 className={css.groupTitle}>{group.label}</h3>
          <ul className={css.list}>
            {group.entries.map(entry => <Entry key={entry.key} entry={entry} />)}
          </ul>
        </section>
      ))}
    </div>
  )
}
