/** 财务暂未开放能力说明面板：展示业务状态与数据来源，不伪造业务记录。 */
import css from './finance-center.module.css'

/** 展示暂未开放或数据不完整时的说明面板，始终保留状态标签与数据来源。 */
export function FinancePendingPanel({ title, statusLabel = '暂未开放', sourceLabel, description, points }: {
  readonly title: string
  readonly statusLabel?: string | undefined
  readonly sourceLabel: string
  readonly description: string
  readonly points?: readonly string[]
}) {
  return <section className={css.pendingPanel} aria-label={title}>
    <header>
      <h2>{title}</h2>
      <span className={css.gradeBadge} data-tone="pending">{statusLabel}</span>
    </header>
    <p className={css.pendingValue}>— — —</p>
    <p>{description}</p>
    {points !== undefined && points.length > 0 && <ul className={css.pendingList}>
      {points.map(point => <li key={point}>{point}</li>)}
    </ul>}
    <p className={css.pendingSource}>数据来源：{sourceLabel}</p>
  </section>
}
