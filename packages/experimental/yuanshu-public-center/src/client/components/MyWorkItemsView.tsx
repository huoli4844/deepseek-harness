/**
 * 待办汇总展示组件：渲染插件待办统计、插件筛选、关键词过滤与分组事项列表。
 *
 * 纯展示组件，不请求数据、不持有状态；点击事项或入口由注入回调跳转到对应工作台。
 */
import type { MyWorkAggregateModel } from '../my-work-items-model.ts'
import css from '../my-work-items.module.css'

/** 待办汇总展示组件属性。 */
export interface MyWorkItemsViewProps {
  readonly model: MyWorkAggregateModel
  readonly onFilterChange: (filterId: string) => void
  readonly onQueryChange: (query: string) => void
  readonly onRefresh: () => void
  readonly onOpenPanel: (panelId: string) => boolean
}

/**
 * 渲染插件待办汇总视图。
 * @param props - 汇总视图模型与筛选、刷新、跳转回调。
 * @returns 待办汇总元素。
 */
export function MyWorkItemsView({ model, onFilterChange, onQueryChange, onRefresh, onOpenPanel }: MyWorkItemsViewProps) {
  return (
    <section className={css.view} aria-label="待办汇总">
      <section className={css.hero} aria-label="插件待办总览">
        <div className={css.heroText}>
          <span className={css.heroEyebrow}>插件待办 · 待办汇总</span>
          <strong className={css.heroTitle}>我的待办汇总</strong>
          <p className={css.heroNote}>汇总各业务插件提交的当前员工待办，点击事项可进入对应工作台处理。</p>
        </div>
        <div className={css.heroStats}>
          <article className={css.heroStat}>
            <span>全部待办</span>
            <strong>{model.loading || model.totalCount === undefined ? '— — —' : model.totalCount}</strong>
            <small>各插件实时汇总</small>
          </article>
          <article className={css.heroStat} data-tone="task">
            <span>已接入插件</span>
            <strong>{model.sourceCount}</strong>
            <small>提供待办数据的插件</small>
          </article>
          <article className={css.heroStat} data-tone="risk">
            <span>未就绪来源</span>
            <strong>{model.loading ? '— — —' : model.incompleteCount}</strong>
            <small>加载中或读取受限</small>
          </article>
        </div>
      </section>
      {model.loading
        ? <p className={css.empty} role="status">{model.emptyText}</p>
        : (
          <>
            <div className={css.toolbar}>
              <div className={css.filters} role="group" aria-label="按插件筛选待办">
                {model.filters.map(option => (
                  <button key={option.id} type="button" className={css.filter} aria-pressed={model.filter === option.id}
                    onClick={() => { onFilterChange(option.id) }}>
                    {option.label} {option.count === undefined ? '—' : option.count}
                  </button>
                ))}
              </div>
              <label className={css.search}>
                <span>关键词</span>
                <input type="search" className={css.searchInput} value={model.query}
                  placeholder="按标题、状态或摘要过滤"
                  onChange={(event) => { onQueryChange(event.target.value) }} />
              </label>
              <button type="button" className={css.button} onClick={onRefresh}>刷新</button>
            </div>
            {model.groups.length === 0
              ? <p className={css.empty}>{model.emptyText}</p>
              : (
                <div className={css.groups}>
                  {model.groups.map(group => (
                    <section key={group.id} className={css.group} aria-label={group.title}>
                      <header className={css.groupHead}>
                        <div>
                          <h3 className={css.groupTitle}>{group.title}</h3>
                          <span className={css.groupMeta}>
                            {group.state === 'ready' ? `共 ${group.items.length} 项` : '来源未就绪'}
                          </span>
                        </div>
                        <button type="button" className={css.filter}
                          onClick={() => { onOpenPanel(group.panelId) }}>{group.openLabel}</button>
                      </header>
                      {group.stateText !== undefined && <p className={css.empty}>{group.stateText}</p>}
                      {group.items.length === 0
                        ? group.state === 'ready' && group.stateText === undefined
                          && <p className={css.empty}>{group.emptyText ?? '当前没有待处理事项。'}</p>
                        : (
                          <ul className={css.list}>
                            {group.items.map(item => (
                              <li key={item.key}>
                                <button type="button" className={css.item}
                                  onClick={() => { onOpenPanel(item.panelId) }}>
                                  <span className={css.itemHead}>
                                    <span className={css.itemTitle}>{item.title}</span>
                                    {item.status !== '' && (
                                      <span className={css.tag} data-tone={item.tone}>{item.status}</span>
                                    )}
                                  </span>
                                  {item.summary !== '' && <span className={css.meta}>{item.summary}</span>}
                                  {item.meta !== '' && <span className={css.itemFoot}>{item.meta}</span>}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                    </section>
                  ))}
                </div>
              )}
          </>
        )}
    </section>
  )
}
