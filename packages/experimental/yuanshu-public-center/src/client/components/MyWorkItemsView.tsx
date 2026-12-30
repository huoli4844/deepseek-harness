/**
 * 待办汇总展示组件：状态与类型筛选、概览卡片、统一事项表格与最近关注。
 *
 * 纯展示组件，不请求数据；筛选与操作由容器回调处理。
 */
import type { MyWorkTodoModel, MyWorkTodoRow } from '../my-work-todo-model.ts'
import css from '../my-work-items.module.css'

/** 待办汇总展示组件属性。 */
export interface MyWorkItemsViewProps {
  readonly model: MyWorkTodoModel
  readonly onStatusChange: (status: MyWorkTodoModel['statusFilter']) => void
  readonly onSourceChange: (source: string) => void
  readonly onQueryChange: (query: string) => void
  readonly onRefresh: () => void
  readonly onOpenPanel: (panelId: string) => boolean
  readonly onToggleLocal: (row: MyWorkTodoRow) => void
  readonly onDeleteLocal: (row: MyWorkTodoRow) => void
}

function shortDate(value: string | undefined): string {
  if (value === undefined) return '— — —'
  return value.length >= 10 ? value.slice(5) : value
}

/**
 * 渲染待办汇总视图。
 * @param props - 汇总模型与筛选、刷新、办理、本机待办操作回调。
 * @returns 待办汇总元素。
 */
export function MyWorkItemsView({
  model,
  onStatusChange,
  onSourceChange,
  onQueryChange,
  onRefresh,
  onOpenPanel,
  onToggleLocal,
  onDeleteLocal,
}: MyWorkItemsViewProps) {
  if (model.loading) {
    return (
      <section className={css.view} aria-label="待办汇总">
        <div className={css.loadingCard} role="status">
          <p>正在汇总各工作台待办……</p>
        </div>
      </section>
    )
  }
  return (
    <section className={css.view} aria-label="待办汇总">
      <section className={css.filterCard} aria-label="待办筛选">
        <div className={css.filterRow}>
          <span className={css.filterLabel}>事项状态</span>
          <div className={css.filterOptions} role="group" aria-label="按状态筛选待办">
            {model.statusFilters.map(option => (
              <button key={option.id} type="button" className={css.filterOption}
                aria-pressed={model.statusFilter === option.id}
                onClick={() => { onStatusChange(option.id as MyWorkTodoModel['statusFilter']) }}>
                {option.label} {option.count ?? 0}
              </button>
            ))}
          </div>
        </div>
        <div className={css.filterRow}>
          <span className={css.filterLabel}>事项类型</span>
          <div className={css.filterOptions} role="group" aria-label="按类型筛选待办">
            {model.sourceFilters.map(option => (
              <button key={option.id} type="button" className={css.filterOption}
                aria-pressed={model.sourceFilter === option.id}
                onClick={() => {
                  onSourceChange(option.id === model.sourceFilter && option.id !== 'all' ? 'all' : option.id)
                }}>
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className={css.kpiGrid} aria-label="待办概览">
        {model.kpis.map(kpi => (
          <article key={kpi.key} className={css.kpiCard} data-tone={kpi.tone}>
            <span className={css.kpiIcon} data-tone={kpi.tone} aria-hidden>◆</span>
            <div className={css.kpiBody}>
              <span>{kpi.label}</span>
              <strong>{kpi.value}</strong>
              <small>{kpi.detail}</small>
            </div>
          </article>
        ))}
      </section>
      {(model.incompleteCount > 0 || model.localFailed) && (
        <p className={css.notice} role="status">
          {model.incompleteCount > 0 ? `${model.incompleteCount} 个插件来源未就绪` : ''}
          {model.incompleteCount > 0 && model.localFailed ? '，' : ''}
          {model.localFailed ? '本机待办读取失败' : ''}，可稍后刷新重试。
        </p>
      )}
      <section className={css.tableCard} aria-label="事项列表">
        <header className={css.tableHead}>
          <div className={css.tableTitle}>
            <h3>事项列表</h3>
            <span>共 {model.rows.length} 项</span>
          </div>
          <div className={css.tableTools}>
            <label className={css.search}>
              <span>搜索</span>
              <input type="search" className={css.searchInput} value={model.query}
                placeholder="按事项、类型或说明过滤"
                onChange={(event) => { onQueryChange(event.target.value) }} />
            </label>
            <button type="button" className={css.refreshButton} onClick={onRefresh}>刷新</button>
          </div>
        </header>
        <div className={css.tableColumns} aria-hidden="true">
          <span>事项名称</span><span>事项类型</span><span>当前状态</span>
          <span>截止时间</span><span>事项说明</span><span>操作</span>
        </div>
        {model.rows.length === 0
          ? <p className={css.empty}>{model.emptyText}</p>
          : (
            <div className={css.tableRows} role="list" aria-label="待办事项">
              {model.rows.map(row => (
                <article key={row.key} className={css.tableRow} role="listitem" data-lifecycle={row.lifecycle}>
                  <div className={css.titleCell}>
                    <strong>{row.title}</strong>
                    {row.businessStatus !== '' && row.businessStatus !== row.lifecycleLabel
                      && row.businessStatus !== '本机待办' && (
                      <span className={css.businessTag} data-tone={row.tone}>{row.businessStatus}</span>
                    )}
                  </div>
                  <span className={css.typeCell}><i data-tone={row.tone} aria-hidden />{row.sourceLabel}</span>
                  <span className={css.statusCell}>
                    <span className={css.statusBadge} data-lifecycle={row.lifecycle}>{row.lifecycleLabel}</span>
                  </span>
                  <span className={css.dueCell}>{shortDate(row.dueDate)}</span>
                  <span className={css.summaryCell} title={row.summary === '' ? row.meta : row.summary}>
                    {row.summary === '' ? (row.meta === '' ? '— — —' : row.meta) : row.summary}
                  </span>
                  <span className={css.actionCell}>
                    {row.localId !== undefined
                      ? (
                        <>
                          <button type="button" className={css.rowAction}
                            aria-label={row.done ? `重新打开 ${row.title}` : `完成 ${row.title}`}
                            onClick={() => { onToggleLocal(row) }}>{row.done ? '重开' : '完成'}</button>
                          <button type="button" className={css.rowAction} aria-label={`删除 ${row.title}`}
                            onClick={() => { onDeleteLocal(row) }}>删除</button>
                        </>
                      )
                      : (
                        <button type="button" className={css.rowAction} disabled={row.panelId === undefined}
                          aria-label={`办理 ${row.title}`}
                          onClick={() => { if (row.panelId !== undefined) onOpenPanel(row.panelId) }}>去处理</button>
                      )}
                  </span>
                </article>
              ))}
            </div>
          )}
      </section>
      {model.attention.length > 0 && (
        <section className={css.attentionSection} aria-label="最近关注">
          <header className={css.attentionHead}><h3>最近关注</h3><span>优先展示逾期与待跟进事项</span></header>
          <div className={css.attentionGrid}>
            {model.attention.map((item) => {
              const content = <>
                <div className={css.attentionTitle}>
                  <span className={css.sourceTag}>{item.sourceLabel}</span>
                  <strong>{item.title}</strong>
                </div>
                {item.summary !== '' && <p>{item.summary}</p>}
                {item.meta !== '' && <small>{item.meta}</small>}
              </>
              return item.panelId === undefined
                ? <div key={item.key} className={css.attentionCard}>{content}</div>
                : (
                  <button key={item.key} type="button" className={css.attentionCard}
                    onClick={() => { onOpenPanel(item.panelId ?? '') }}>
                    {content}
                  </button>
                )
            })}
          </div>
        </section>
      )}
      <p className={css.footerHint}>事项类型按来源归类，再次点击已选类型可取消筛选；点击“去处理”进入对应工作台，本机待办可直接完成或删除。</p>
    </section>
  )
}
