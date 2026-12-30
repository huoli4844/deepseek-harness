/** 质量图表展示：消费已计算的指标并复用受控图表引擎，不发起请求或维护业务状态。 */
/* oxlint-disable react-perf/jsx-no-new-function-as-prop -- 图表明细回调需要捕获当前指标。 */
import { Button, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ChartView } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ChartSpec } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualityDictionaries, QualityDictionaryCode, QualityMetric } from './model.ts'
import { qualityFieldLabel, qualityLabel, qualityMetricHint, qualityStateLabel, qualityValue } from './presentation.ts'
import css from './quality-center.module.css'

const DISTRIBUTION_DICTIONARIES: Readonly<Partial<Record<QualityMetric['id'], QualityDictionaryCode>>> = {
  conclusions: 'ss_incoming_inspection_conclusion',
  dispositions: 'qwh_ncm_disposition_method',
  severity: 'ss_quality_severity',
  categories: 'ss_quality_exception_category',
}

/** 将稳定指标转换为受控图表；空环图不显示虚假完整圆。 */
function chart(metric: QualityMetric, t: WorkbenchT, dictionaries?: QualityDictionaries): ChartSpec | undefined {
  if (metric.state !== 'ready' || !metric.points.length) return undefined
  const title = t(`quality.${metric.id}`), unit = t(`quality.unit.${metric.unit}`)
  const dictionary = DISTRIBUTION_DICTIONARIES[metric.id]
  const pointLabel = (raw: string): string => dictionary === undefined
    ? qualityLabel(raw, t) : qualityFieldLabel(raw, dictionary, t, dictionaries)
  if (['conclusions', 'dispositions', 'severity', 'completion'].includes(metric.id)) {
    if (!metric.points.some(point => point.value > 0)) return undefined
    return { kind: 'donut', title, unit: metric.id === 'completion' ? t('quality.unit.records') : unit,
      items: metric.points.map(point => ({ name: pointLabel(point.label), value: point.value })) }
  }
  const data = { labels: metric.points.map(point => pointLabel(point.label)),
    series: [{ name: title, values: metric.points.map(point => point.value) }] }
  return metric.id === 'inspectedTrend' ? { kind: 'line', title, unit, data }
    : { kind: 'bar', title, unit, stacked: false, data }
}
/** 加载、受限、缺字段与无样本分别提示；不补零。 */
export function QualityState({ metric }: { readonly metric: QualityMetric }) {
  return <p className={css.state} role={metric.state === 'failure' ? 'alert' : 'status'}>
    <strong>— — —</strong><span>{qualityStateLabel(metric.state)}</span>
  </p>
}
/** 图表标题与查看明细；所有明细按钮只在真实集合可用时启用。 */
export function QualityChartCard({ metric, t, dictionaries, onDetails }: {
  readonly metric: QualityMetric
  readonly t: WorkbenchT
  readonly dictionaries?: QualityDictionaries | undefined
  readonly onDetails: (metric: QualityMetric) => void
}) {
  const spec = chart(metric, t, dictionaries)
  return <section className={css.card} data-wide={metric.id === 'inspectedTrend' || metric.id === 'categories'}>
    <header><h2>{t(`quality.${metric.id}`)}</h2>
      <Button size="sm" variant="toolbar" disabled={metric.state !== 'ready'}
        aria-label={`${t(`quality.${metric.id}`)} · ${t('quality.details')}`} title={t('quality.details')}
        icon={<IconChevronRightOutlineRegular size={14} />} onClick={() => { onDetails(metric) }} />
    </header>
    <p className={css.hint}>{qualityMetricHint(metric.id, t)}</p>
    {metric.state !== 'ready' ? <QualityState metric={metric} />
      : spec ? <>
        {metric.id === 'completion' && <p className={css.ratio}>{qualityValue(metric.value, true)}%</p>}
        <div className={css.chart}><ChartView spec={spec} /></div>
      </> : <p className={css.empty}>{t('quality.empty')}</p>}
  </section>
}
