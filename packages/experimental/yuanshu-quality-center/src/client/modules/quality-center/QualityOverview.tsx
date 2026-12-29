/** 质量指标与关注项纯展示：显示准备好的数值和状态，不读取数据或计算业务统计。 */
/* oxlint-disable react-perf/jsx-no-new-function-as-prop -- 指标点击回调需要捕获当前指标。 */
import { Button, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualityMetric } from './model.ts'
import { qualityAttentionLedger } from './quality-navigation.ts'
import { qualityMetricHint, qualityStateLabel, qualityValue } from './presentation.ts'
import { QualityState } from './QualityCharts.tsx'
import css from './quality-center.module.css'

/** 顶部指标固定在滚动区外，文字及数字居中。 */
export function QualityKpis({ metrics, t, onDetails }: {
  readonly metrics: readonly QualityMetric[]
  readonly t: WorkbenchT
  readonly onDetails: (metric: QualityMetric) => void
}) {
  return <div className={css.kpis}>{metrics.map(metric => <button type="button" key={metric.id} className={css.kpi}
    disabled={metric.state !== 'ready'} aria-label={`${t(`quality.${metric.id}`)} · ${t('quality.details')}`}
    onClick={() => { onDetails(metric) }}>
    <span>{t(`quality.${metric.id}`)}</span>
    {metric.state === 'ready' ? <strong>{qualityValue(metric.value)}</strong>
      : <QualityState metric={metric} />}
  </button>)}</div>
}
/** 当前风险与尚不具备统计基础的关注项，单项受限不阻止其他项展示。 */
export function QualityAttention({ metrics, t, onDetails, onOpenLedger }: {
  readonly metrics: readonly QualityMetric[]
  readonly t: WorkbenchT
  readonly onDetails: (metric: QualityMetric) => void
  readonly onOpenLedger?: ((metric: QualityMetric) => void) | undefined
}) {
  return <section className={`${css.card} ${css.attention}`}><h2>{t('quality.attention')}</h2>
    {metrics.map(metric => <div key={metric.id} className={css.risk}
      data-hot={metric.state === 'ready' && (metric.value ?? 0) > 0 ? 'true' : undefined}>
      <div className={css.riskMain}>
        <h3>{t(`quality.${metric.id}`)}</h3><p>{qualityMetricHint(metric.id, t)}</p>
        <div className={css.riskMeta}>
          {metric.state !== 'ready' && <small>{qualityStateLabel(metric.state)}</small>}
          {onOpenLedger !== undefined && qualityAttentionLedger(metric.id) !== undefined &&
            <button type="button" className={css.riskLink} aria-label={`${t(`quality.${metric.id}`)} · 进入台账`}
              onClick={() => { onOpenLedger(metric) }}>进入台账</button>}
        </div>
      </div>
      <strong>{metric.state === 'ready' ? qualityValue(metric.value) : '— — —'}</strong>
      <Button size="sm" variant="toolbar" disabled={metric.state !== 'ready'}
        aria-label={`${t(`quality.${metric.id}`)} · ${t('quality.details')}`} title={t('quality.details')}
        icon={<IconChevronRightOutlineRegular size={14} />} onClick={() => { onDetails(metric) }} />
    </div>)}
  </section>
}
