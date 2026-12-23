/**
 * 工作台事项展示组件：渲染类别筛选、关键词过滤、事项列表、详情字段与加载状态。
 *
 * 纯展示组件，不请求数据、不持有状态；筛选与选中结果由视图模型计算。
 */
import type { WorkbenchKindFilter } from '../my-tasks-model.ts'
import type { WorkbenchItemView, WorkbenchItemsViewModel, WorkbenchItemsViewState } from '../my-tasks-viewmodel.ts'
import css from '../my-tasks.module.css'

/** 工作台事项展示组件属性。 */
export interface WorkbenchItemsViewProps {
  readonly state: WorkbenchItemsViewState
  readonly onKindChange: (kind: WorkbenchKindFilter) => void
  readonly onQueryChange: (query: string) => void
  readonly onSelect: (key: string) => void
  readonly onRefresh: () => void
}

/** 非就绪状态提示文案。 */
const STATE_TEXT = {
  loading: '正在读取工作台事项……',
  'login-required': '未登录或登录已失效，请先登录后再查看工作台事项。',
  denied: '当前账号无权读取工作台事项，请联系管理员开通权限。',
  failure: '工作台事项读取失败，请稍后刷新重试。',
} as const

/** 渲染详情字段与来源说明。 */
function ItemDetail({ item, sourceText }: { readonly item: WorkbenchItemView; readonly sourceText: string }) {
  return (
    <aside className={css.detail} aria-label="事项详情">
      <header className={css.detailHeader}>
        <h3 className={css.detailTitle}>{item.title}</h3>
        <span className={css.tag} data-kind={item.kind}>{item.kindLabel}</span>
        <span className={css.tag}>{item.statusText}</span>
      </header>
      <dl className={css.fields}>
        {item.fields.map(field => (
          <div key={field.label} className={css.field}>
            <dt>{field.label}</dt>
            <dd>{field.value}</dd>
          </div>
        ))}
      </dl>
      <p className={css.source}>{sourceText}</p>
      <p className={css.hint}>统一任务中心只汇总展示，不在此直接写入；处置、判定与关闭请回到来源工作台完成。</p>
    </aside>
  )
}

/** 渲染就绪状态下的筛选、列表与详情。 */
function ReadyContent({ model, onKindChange, onQueryChange, onSelect, onRefresh }: {
  readonly model: WorkbenchItemsViewModel
  readonly onKindChange: (kind: WorkbenchKindFilter) => void
  readonly onQueryChange: (query: string) => void
  readonly onSelect: (key: string) => void
  readonly onRefresh: () => void
}) {
  return (
    <>
      <div className={css.toolbar}>
        <div className={css.filters} role="group" aria-label="按类别筛选工作台事项">
          {model.filters.map(option => (
            <button key={option.id} type="button" className={css.filter} aria-pressed={model.kind === option.id}
              onClick={() => { onKindChange(option.id) }}>
              {option.label} {option.count}
            </button>
          ))}
        </div>
        <label className={css.search}>
          <span>关键词</span>
          <input type="search" className={css.searchInput} value={model.query}
            placeholder="按标题、编号、项目或负责人过滤"
            onChange={(event) => { onQueryChange(event.target.value) }} />
        </label>
        <button type="button" className={css.button} onClick={onRefresh}>刷新</button>
      </div>
      {model.workbenchName !== '' && <p className={css.workbenchName}>岗位工作台投影：{model.workbenchName}</p>}
      <div className={css.split}>
        <div className={css.listPanel}>
          <p className={css.count}>共 {model.totalCount} 条，当前筛选 {model.items.length} 条</p>
          {model.items.length === 0
            ? <p className={css.empty}>{model.emptyText}</p>
            : (
              <ul className={css.list}>
                {model.items.map(item => (
                  <li key={item.key}>
                    <button type="button" className={css.item} aria-pressed={model.selected?.key === item.key}
                      onClick={() => { onSelect(item.key) }}>
                      <span className={css.itemTitle}>{item.title}</span>
                      <span className={css.tags}>
                        <span className={css.tag} data-kind={item.kind}>{item.kindLabel}</span>
                        <span className={css.tag}>{item.statusText}</span>
                      </span>
                      {item.meta.length > 0 && <span className={css.meta}>{item.meta.join(' · ')}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
        </div>
        {model.selected === undefined
          ? <aside className={css.detail} aria-label="事项详情"><p className={css.empty}>选择左侧事项查看字段与来源。</p></aside>
          : <ItemDetail item={model.selected} sourceText={model.sourceText} />}
      </div>
    </>
  )
}

/**
 * 渲染工作台事项视图。
 * @param props - 视图状态与筛选、选中、刷新回调。
 * @returns 工作台事项元素。
 */
export function WorkbenchItemsView({ state, onKindChange, onQueryChange, onSelect, onRefresh }: WorkbenchItemsViewProps) {
  const counts = state.state === 'ready'
    ? {
      all: state.model.totalCount,
      risk: state.model.filters.find(option => option.id === 'risk')?.count ?? 0,
      task: state.model.filters.find(option => option.id === 'task')?.count ?? 0,
    }
    : undefined
  return (
    <section className={css.view} aria-label="工作台事项">
      <section className={css.hero} aria-label="任务与待办总览">
        <div className={css.heroText}>
          <span className={css.heroEyebrow}>任务与待办 · 工作台事项</span>
          <strong className={css.heroTitle}>个人事项总览</strong>
        </div>
        <div className={css.heroStats}>
          <article className={css.heroStat}><span>全部事项</span><strong>{counts === undefined ? '— — —' : counts.all}</strong><small>当前岗位投影</small></article>
          <article className={css.heroStat} data-tone="risk"><span>风险事项</span><strong>{counts === undefined ? '— — —' : counts.risk}</strong><small>需优先跟进</small></article>
          <article className={css.heroStat} data-tone="task"><span>待办任务</span><strong>{counts === undefined ? '— — —' : counts.task}</strong><small>待推进事项</small></article>
        </div>
      </section>
      {state.state === 'ready'
        ? (
          <ReadyContent
            model={state.model}
            onKindChange={onKindChange}
            onQueryChange={onQueryChange}
            onSelect={onSelect}
            onRefresh={onRefresh}
          />
        )
        : (
          <div className={css.stateBox}>
            <p className={css.stateNotice} role="status">{STATE_TEXT[state.state]}</p>
            {(state.state === 'failure' || state.state === 'denied') && (
              <button type="button" className={css.button} onClick={onRefresh}>重新读取</button>
            )}
          </div>
        )}
    </section>
  )
}
