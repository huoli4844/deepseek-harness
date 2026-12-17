/** 左侧顶部概览指标，展示当前监控范围的关键计数。 */

import type { KpiItem } from '../model.ts'
import css from '../monitor-center.module.css'

/** 概览指标网格属性。 */
export interface KpiGridProps {
  readonly kpis: readonly KpiItem[]
}

/** 渲染概览指标卡片。 */
export function KpiGrid({ kpis }: KpiGridProps) {
  return (
    <section className={css.card} aria-label="今日运营概览">
      <div className={css.cardHead}>
        <span className={css.cardTitle}>今日运营概览</span>
        <span className={css.cardHint}>演示指标</span>
      </div>
      <div className={css.kpiGrid}>
        {kpis.map(item => (
          <div key={item.id} className={css.kpiCard} data-tone={item.tone}>
            <span className={css.kpiLabel}>{item.label}</span>
            <strong className={css.kpiValue}>{item.value}</strong>
            <span className={css.kpiHint}>{item.hint}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
