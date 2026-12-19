/**
 * 决策队列展示组件：筛选输入、事项列表与选中详情。
 *
 * 纯展示组件，筛选与选中结果都由视图模型给出；缺失字段仅展示说明，不推断严重度等属性。
 */
import type { DecisionsModel } from '../view-model.ts'
import { FieldCard, SectionNotice } from './Primitives.tsx'
import css from '../executive.module.css'

/** 决策队列组件属性。 */
export interface DecisionQueueProps {
  readonly model: DecisionsModel
  readonly onQueryChange: (query: string) => void
  readonly onSelect: (id: string) => void
}

/**
 * 渲染决策队列列表与详情。
 * @param props - 决策队列展示模型与交互回调。
 * @returns 决策队列元素。
 */
export function DecisionQueue({ model, onQueryChange, onSelect }: DecisionQueueProps) {
  if (model.state !== 'ready') {
    return <SectionNotice state={model.state} what="决策队列" />
  }
  if (model.total === 0) {
    return <FieldCard label="决策事项" field={model.placeholder} />
  }
  return (
    <div className={css.decisionLayout}>
      <div className={css.decisionList}>
        <label className={css.searchLabel}>
          筛选决策事项
          <input
            className={css.searchInput}
            type="search"
            value={model.query}
            placeholder="按标题或摘要筛选"
            onChange={(event) => { onQueryChange(event.target.value) }}
          />
        </label>
        <p className={css.hint}>共 {model.total} 项，当前显示 {model.filtered} 项</p>
        {model.filtered === 0
          ? <p className={css.hint}>{model.filterEmptyNote}</p>
          : (
            <ul className={css.list}>
              {model.items.map(item => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={css.listButton}
                    aria-pressed={model.selected?.id === item.id}
                    onClick={() => { onSelect(item.id) }}
                  >
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
      </div>
      {model.selected !== undefined && (
        <article className={css.decisionDetail} aria-label="决策事项详情">
          <h3 className={css.detailTitle}>{model.selected.title}</h3>
          <FieldCard label="事项摘要" field={model.selected.detailField} />
          <p className={css.hint}>{model.detailNote}</p>
          <button type="button" className={css.disabledButton} disabled>查看来源工作台（字段待确认）</button>
        </article>
      )}
    </div>
  )
}
