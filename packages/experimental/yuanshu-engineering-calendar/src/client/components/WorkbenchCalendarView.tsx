/**
 * 工作台日程展示组件：渲染只读聚合列表、来源标签、条数与刷新入口。
 *
 * 纯展示组件，不请求数据、不持有状态、不提供任何写操作；分组与条数由视图模型计算。
 */
import type {
  WorkbenchCalendarEntryView,
  WorkbenchCalendarModel,
  WorkbenchCalendarViewState,
} from '../viewmodel.ts'
import css from './workbench-calendar.module.css'

/** 工作台日程展示组件属性。 */
export interface WorkbenchCalendarViewProps {
  readonly state: WorkbenchCalendarViewState
  readonly onRefresh: () => void
}

/** 非就绪状态提示文案。 */
const STATE_TEXT = {
  loading: '正在读取工作台日程……',
  'login-required': '未登录或登录已失效，请先登录后再查看工作台日程。',
  failure: '工作台日程读取失败，请稍后刷新重试。',
} as const

/** 聚合范围说明：只读展示，不替来源工作台写入。 */
const HINT_TEXT = '日历只汇总展示授权范围内的里程碑、任务与风险截止；办理请回到来源工作台，不在此写入。'

/** 渲染单条条目。 */
function Entry({ entry }: { readonly entry: WorkbenchCalendarEntryView }) {
  return (
    <li className={css.entry} data-kind={entry.kind}>
      <div className={css.entryHead}>
        <span className={css.entryTitle}>{entry.title}</span>
        <span className={css.tag} data-kind={entry.kind}>{entry.kindLabel}</span>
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

/** 渲染就绪状态下的工具栏、未就绪提示与分组列表。 */
function ReadyContent({ model, onRefresh }: { readonly model: WorkbenchCalendarModel; readonly onRefresh: () => void }) {
  const milestoneValue = model.milestoneCount === undefined ? '— — —' : String(model.milestoneCount)
  const assistantValue = model.assistantCount === undefined ? '— — —' : String(model.assistantCount)
  return (
    <>
      <header className={css.hero}>
        <div className={css.heroText}>
          <span className={css.heroEyebrow}>日历 · 工作台日程</span>
          <h2 className={css.heroTitle}>跨工作台截止事项</h2>
        </div>
        <div className={css.heroStats}>
          <article className={css.heroStat}><span>全部事项</span><strong>{model.totalCount}</strong><small>条</small></article>
          <article className={css.heroStat}><span>里程碑</span><strong>{milestoneValue}</strong><small>条</small></article>
          <article className={css.heroStat}><span>风险与任务</span><strong>{assistantValue}</strong><small>条</small></article>
        </div>
      </header>
      <div className={css.toolbar}>
        <p className={css.count}>共 {model.totalCount} 条</p>
        <div className={css.tags}>
          {model.milestoneCount !== undefined && <span className={css.tag}>里程碑 {model.milestoneCount} 条</span>}
          {model.assistantCount !== undefined && <span className={css.tag}>风险与任务 {model.assistantCount} 条</span>}
        </div>
        <span className={css.source}>{model.sourceText}</span>
        <button type="button" className={css.button} onClick={onRefresh}>刷新</button>
      </div>
      <div className={css.scroll}>
        {model.notices.length > 0 && (
          <ul className={css.notices} aria-label="投影读取状态">
            {model.notices.map(notice => (
              <li key={notice.key}><p className={css.notice} role="status">{notice.text}</p></li>
            ))}
          </ul>
        )}
        {model.emptyText !== undefined && <p className={css.empty}>{model.emptyText}</p>}
        {model.groups.map(group => (
          <section key={group.key} className={css.group} aria-label={group.label}>
            <h3 className={css.groupTitle}>{group.label}</h3>
            <ul className={css.list}>
              {group.entries.map(entry => <Entry key={entry.key} entry={entry} />)}
            </ul>
          </section>
        ))}
      </div>
      <p className={css.hint}>{HINT_TEXT}</p>
    </>
  )
}

/**
 * 渲染工作台日程视图。
 * @param props - 视图状态与刷新回调。
 * @returns 工作台日程元素。
 */
export function WorkbenchCalendarView({ state, onRefresh }: WorkbenchCalendarViewProps) {
  return (
    <section className={css.view} aria-label="工作台日程">
      {state.kind === 'ready'
        ? <ReadyContent model={state.model} onRefresh={onRefresh} />
        : (
          <div className={css.stateBox}>
            <p className={css.empty} role="status">{STATE_TEXT[state.kind]}</p>
            {state.kind === 'failure' && (
              <button type="button" className={css.button} onClick={onRefresh}>重新读取</button>
            )}
          </div>
        )}
      {state.kind !== 'ready' && <p className={css.hint}>{HINT_TEXT}</p>}
    </section>
  )
}
