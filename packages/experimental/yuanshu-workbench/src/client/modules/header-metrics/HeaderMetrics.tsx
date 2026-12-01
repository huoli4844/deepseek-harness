/** 顶栏全局指标展示：只显示名称与数值；不负责业务取数。 */
import type { WorkbenchT } from '../../app/page-api.ts'
import { buildAllDemoHeaderMetrics, buildCeoFinanceMetrics, buildLiveHeaderMetrics } from './viewmodel.ts'
import type { HeaderMetricsData } from './model.ts'
import css from './HeaderMetrics.module.css'

/** 展示当前账号可访问岗位的全部指标；演示模式展示全部岗位样本。 */
export function HeaderMetrics({ live, liveData, t }: {
  readonly live: boolean
  readonly liveData?: HeaderMetricsData | undefined
  readonly t: WorkbenchT
}) {
  const finance = live ? buildCeoFinanceMetrics(liveData?.finance) : []
  const briefing = liveData?.kpis === undefined || liveData.kpis.length === 0 ? []
    : buildLiveHeaderMetrics(liveData.kpis)
  const metrics = live ? [...finance, ...briefing] : buildAllDemoHeaderMetrics()
  return <div className={css.strip} aria-label={t('header.metric.all')}>
    {metrics.map((metric, index) => <div className={css.cell} key={`${metric.group ?? metric.groupKey ?? ''}:${metric.labelKey ?? metric.label ?? index}`}>
      <span className={css.label} title={[
        metric.group ?? (metric.groupKey === undefined ? '' : t(metric.groupKey)),
        metric.label ?? (metric.labelKey === undefined ? '' : t(metric.labelKey)),
      ].filter(Boolean).join(' · ')}>
        {metric.group ?? (metric.groupKey === undefined ? '' : t(metric.groupKey))}
        {metric.group !== undefined || metric.groupKey !== undefined ? ' · ' : ''}
        {metric.label ?? (metric.labelKey === undefined ? '' : t(metric.labelKey))}
      </span>
      <strong className={css.value} title={metric.statusKey === undefined ? undefined : t(metric.statusKey)}>
        {metric.value ?? '— — —'}
      </strong>
    </div>)}
    {live && briefing.length === 0 && <div className={css.cell}>
      <span className={css.label}>{t('header.metric.briefing')}</span>
      <strong className={css.value}
        title={t(liveData?.kpis === undefined ? 'header.metric.pending' : 'header.metric.empty')}>— — —</strong>
    </div>}
  </div>
}
