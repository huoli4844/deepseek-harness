/** 组织架构人力概览卡片：只显示视图模型提供的明确数值和数据来源，不请求后台。 */
import type { HrMetricCard } from './lifecycle-viewmodel.ts'
import css from './human-center.module.css'

/** 按内容区宽度自动换行，紧凑呈现人员状态、试用、合同和异动指标。 */
export function HumanMetrics({ cards }: { readonly cards: readonly HrMetricCard[] }) {
  return <section className={css.hrCards} aria-label="人员状态统计">
    {cards.map((card, index) => <div className={css.hrCard} data-primary={index === 0} key={card.label}
      title={card.value === undefined ? `${card.source}：暂无明确指标` : card.source}>
      <span>{card.label}</span><strong>{card.value ?? '—'}</strong>
      {card.value === undefined && <small>{card.source} · 待接入</small>}
    </div>)}
  </section>
}
