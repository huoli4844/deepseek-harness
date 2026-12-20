/** 左侧顶部概览指标，展示当前监控范围的关键计数。 */

import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { KpiItem } from '../model.ts'
import css from '../monitor-center.module.css'

/** 概览指标网格属性。 */
export interface KpiGridProps {
  readonly kpis: readonly KpiItem[]
}

/** 渲染概览指标卡片。 */
export function KpiGrid({ kpis }: KpiGridProps) {
  const t = useLocaleText()
  return (
    <section className={css.card} aria-label={t('monitor.kpi.title')}>
      <div className={css.cardHead}>
        <span className={css.cardTitle}>{t('monitor.kpi.title')}</span>
        <span className={css.cardHint}>{t('monitor.kpi.hint')}</span>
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
