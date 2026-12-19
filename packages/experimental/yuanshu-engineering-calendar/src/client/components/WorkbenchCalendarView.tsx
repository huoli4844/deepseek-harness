/**
 * 工作台日程展示组件：渲染月历与列表切换、月份导航、统计与读取状态提示。
 *
 * 纯展示组件，不请求数据、不持有状态、不提供任何写操作；月历与选中状态由容器传入。
 */
import type {
  WorkbenchCalendarAgendaView,
  WorkbenchCalendarModel,
  WorkbenchCalendarViewMode,
  WorkbenchCalendarViewState,
} from '../viewmodel.ts'
import { WorkbenchCalendarList } from './WorkbenchCalendarList.tsx'
import { WorkbenchCalendarMonth } from './WorkbenchCalendarMonth.tsx'
import css from './workbench-calendar.module.css'

/** 工作台日程展示组件属性。 */
export interface WorkbenchCalendarViewProps {
  readonly state: WorkbenchCalendarViewState
  readonly agenda?: WorkbenchCalendarAgendaView | undefined
  readonly viewMode: WorkbenchCalendarViewMode
  readonly selectedKey?: string | undefined
  readonly onViewModeChange: (mode: WorkbenchCalendarViewMode) => void
  readonly onShiftMonth: (direction: 1 | -1) => void
  readonly onToday: () => void
  readonly onSelectEntry: (key: string | undefined) => void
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

/** 就绪状态下的头部、工具栏与月历/列表内容。 */
function ReadyContent({ model, agenda, viewMode, selectedKey, onViewModeChange, onShiftMonth, onToday, onSelectEntry, onRefresh }: {
  readonly model: WorkbenchCalendarModel
  readonly agenda: WorkbenchCalendarAgendaView | undefined
  readonly viewMode: WorkbenchCalendarViewMode
  readonly selectedKey: string | undefined
  readonly onViewModeChange: (mode: WorkbenchCalendarViewMode) => void
  readonly onShiftMonth: (direction: 1 | -1) => void
  readonly onToday: () => void
  readonly onSelectEntry: (key: string | undefined) => void
  readonly onRefresh: () => void
}) {
  const milestoneValue = model.milestoneCount === undefined ? '— — —' : String(model.milestoneCount)
  const assistantValue = model.assistantCount === undefined ? '— — —' : String(model.assistantCount)
  const shownAgenda = viewMode === 'calendar' ? agenda : undefined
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
        <div className={css.viewSwitch} role="group" aria-label="日程视图切换">
          <button
            type="button"
            className={css.viewSwitchButton}
            aria-pressed={viewMode === 'calendar'}
            onClick={() => { onViewModeChange('calendar') }}
          >
            月视图
          </button>
          <button
            type="button"
            className={css.viewSwitchButton}
            aria-pressed={viewMode === 'list'}
            onClick={() => { onViewModeChange('list') }}
          >
            列表视图
          </button>
        </div>
        {shownAgenda !== undefined && (
          <div className={css.navGroup}>
            <button type="button" className={css.navButton} onClick={() => { onShiftMonth(-1) }}>‹ 上月</button>
            <h2 className={css.periodTitle}>{shownAgenda.month.title}</h2>
            <button type="button" className={css.navButton} onClick={() => { onShiftMonth(1) }}>下月 ›</button>
            <button type="button" className={css.navButton} onClick={onToday}>今天</button>
          </div>
        )}
        <p className={css.count}>共 {model.totalCount} 条</p>
        <div className={css.tags}>
          {model.milestoneCount !== undefined && <span className={css.tag}>里程碑 {model.milestoneCount} 条</span>}
          {model.assistantCount !== undefined && <span className={css.tag}>风险与任务 {model.assistantCount} 条</span>}
        </div>
        <span className={css.source}>{model.sourceText}</span>
        <button type="button" className={css.button} onClick={onRefresh}>刷新</button>
      </div>
      {model.notices.length > 0 && (
        <ul className={css.notices} aria-label="投影读取状态">
          {model.notices.map(notice => (
            <li key={notice.key}><p className={css.notice} role="status">{notice.text}</p></li>
          ))}
        </ul>
      )}
      {model.emptyText !== undefined && <p className={css.empty}>{model.emptyText}</p>}
      {shownAgenda !== undefined
        ? (
          <WorkbenchCalendarMonth
            agenda={shownAgenda}
            selectedKey={selectedKey}
            hint={HINT_TEXT}
            onSelectEntry={onSelectEntry}
          />
        )
        : <WorkbenchCalendarList model={model} />}
      {shownAgenda === undefined && <p className={css.hint}>{HINT_TEXT}</p>}
    </>
  )
}

/**
 * 渲染工作台日程视图。
 * @param props - 视图状态、月历数据与交互回调。
 * @returns 工作台日程元素。
 */
export function WorkbenchCalendarView({
  state,
  agenda,
  viewMode,
  selectedKey,
  onViewModeChange,
  onShiftMonth,
  onToday,
  onSelectEntry,
  onRefresh,
}: WorkbenchCalendarViewProps) {
  return (
    <section className={css.view} aria-label="工作台日程">
      {state.kind === 'ready'
        ? (
          <ReadyContent
            model={state.model}
            agenda={agenda}
            viewMode={viewMode}
            selectedKey={selectedKey}
            onViewModeChange={onViewModeChange}
            onShiftMonth={onShiftMonth}
            onToday={onToday}
            onSelectEntry={onSelectEntry}
            onRefresh={onRefresh}
          />
        )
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
