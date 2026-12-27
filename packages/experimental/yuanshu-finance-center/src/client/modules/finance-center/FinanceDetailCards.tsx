/** 财务明细卡片弹窗：以卡片展示统计明细，不发起请求或执行写入。 */
import { WorkbenchModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceDetailCard } from './finance-cards-viewmodel.ts'
import css from './finance-center.module.css'

/** 展示对应财务统计的摘要卡片与空态，关闭由父级控制。 */
export function FinanceDetailCards({ title, closeLabel, emptyLabel, cards, onClose }: {
  readonly title: string
  readonly closeLabel: string
  readonly emptyLabel: string
  readonly cards: readonly FinanceDetailCard[]
  readonly onClose: () => void
}) {
  return <WorkbenchModal open title={title} closeLabel={closeLabel} onClose={onClose} maxWidth={1120}>
    <div className={css.detailBody}>
      <p className={css.detailCount}>当前结果总数<strong>{cards.length}</strong></p>
      {cards.length === 0 && <p className={css.detailEmpty}>{emptyLabel}</p>}
      {cards.length > 0 && <div className={css.detailGrid}>{cards.map(card => <article key={card.key} className={css.detailCard}>
        <header><strong>{card.heading}</strong>
          {card.statusLabel !== undefined && <span className={css.detailStatus}>{card.statusLabel}</span>}
        </header>
        {card.fields.length > 0 && <dl className={css.detailFields}>{card.fields.map(item =>
          <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>}
      </article>)}</div>}
    </div>
  </WorkbenchModal>
}
