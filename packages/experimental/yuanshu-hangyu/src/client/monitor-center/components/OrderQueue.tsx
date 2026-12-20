/** 左侧监控队列：按风险顺序展示订单，点击后联动中央链路与右侧详情。 */

import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { OrderRowView } from '../model.ts'
import css from '../monitor-center.module.css'

/** 监控队列属性。 */
export interface OrderQueueProps {
  readonly rows: readonly OrderRowView[]
  readonly onSelect: (orderId: string) => void
}

/** 渲染订单监控卡片列表。 */
export function OrderQueue({ rows, onSelect }: OrderQueueProps) {
  const t = useLocaleText()
  return (
    <section className={`${css.card} ${css.growCard}`} aria-label={t('monitor.queue.title')}>
      <div className={css.cardHead}>
        <span className={css.cardTitle}>{t('monitor.queue.title')}</span>
        <span className={css.cardHint}>{t('monitor.queue.count', { count: rows.length })}</span>
      </div>
      <div className={css.queue}>
        {rows.length === 0 ? <p className={css.emptyState}>{t('monitor.queue.empty')}</p> : null}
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
              <span>{t('monitor.queue.stage', { stage: row.currentStage })}</span>
              <span>{t('monitor.queue.due', { date: row.dueDate })}</span>
            </span>
            <span className={css.orderMeta}>
              <span>{t('monitor.queue.owner', { owner: row.owner })}</span>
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
