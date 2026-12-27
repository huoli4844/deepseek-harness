/** 财务待接入说明面板：展示 B/C 类档位与数据来源，不伪造业务记录。 */
import css from './finance-center.module.css'

/** 展示待接入或字段待确认的说明面板，始终保留状态标签与数据来源。 */
export function FinancePendingPanel({ title, grade, statusLabel, sourceLabel, description, points }: {
  readonly title: string
  readonly grade: 'B' | 'C'
  readonly statusLabel: string
  readonly sourceLabel: string
  readonly description: string
  readonly points?: readonly string[]
}) {
  return <section className={css.pendingPanel} aria-label={title}>
    <header>
      <h2>{title}</h2>
      <span className={css.gradeBadge} data-grade={grade}>{grade} 类 · {statusLabel}</span>
    </header>
    <p className={css.pendingValue}>— — —</p>
    <p>{description}</p>
    {points !== undefined && points.length > 0 && <ul className={css.pendingList}>
      {points.map(point => <li key={point}>{point}</li>)}
    </ul>}
    <p className={css.pendingSource}>数据来源：{sourceLabel}</p>
  </section>
}
