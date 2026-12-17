/** 左侧监控队列：按风险顺序展示订单，点击后联动中央链路与右侧详情。 */

import type { OrderRowView } from '../model.ts'
import css from '../monitor-center.module.css'

/** 监控队列属性。 */
export interface OrderQueueProps {
  readonly rows: readonly OrderRowView[]
  readonly onSelect: (orderId: string) => void
}

/** 渲染订单监控卡片列表。 */
export function OrderQueue({ rows, onSelect }: OrderQueueProps) {
  return (
    <section className={`${css.card} ${css.growCard}`} aria-label="监控队列">
      <div className={css.cardHead}>
        <span className={css.cardTitle}>监控队列</span>
        <span className={css.cardHint}>{rows.length} 笔订单</span>
      </div>
      <div className={css.queue}>
        {rows.length === 0 ? <p className={css.emptyState}>没有匹配当前搜索条件的订单。</p> : null}
        {rows.map(row => (
          <button
            key={row.id}
            type="button"
            className={`${css.orderCard}${row.selected ? ` ${css.orderCardSelected}` : ''}`}
            aria-pressed={row.selected}
            onClick={() => { onSelect(row.id) }}
          >
            <span className={css.orderTop}>
              <span className={css.orderCode}>{row.code}</span>
              <span className={css.badge} data-tone={row.tone}>{row.statusLabel}</span>
            </span>
            <span className={css.orderName}>{row.name}</span>
            <span className={css.orderRisk} title={row.riskReason}>{row.riskReason}</span>
            <span className={css.orderMeta}>
              <span>当前阶段：{row.currentStage}</span>
              <span>交期：{row.dueDate}</span>
            </span>
            <span className={css.orderMeta}>
              <span>责任人：{row.owner}</span>
              <span>{row.progressLabel}</span>
            </span>
            <span className={css.progressTrack} aria-hidden="true">
              <span
                className={css.progressFill}
                data-tone={row.tone}
                style={{ width: `${String(row.progress)}%` }}
              />
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
