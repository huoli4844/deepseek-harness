/** 物资看板纯展示：消费已计算的统计与受控图表，继承系统样式，不请求数据或管理业务状态。 */
import { Button, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useCallback } from 'react'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ChartView } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ChartHover } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialBoard, MaterialMetric, MaterialSnapshot } from './model.ts'
import { materialChart, materialHint, materialPointLabel, materialStateLabel, materialValue } from './presentation.ts'
import { materialRiskTarget } from './material-ledger.ts'
import { MaterialDistribution } from './MaterialDistribution.tsx'
import css from './material-center.module.css'

interface ViewProps {
  readonly t: WorkbenchT
  readonly onDetails: (metric: MaterialMetric) => void
}
/** 不同失败原因均保持未知，真实空集合由 ready 状态单独显示。 */
function ReadState({ metric }: { readonly metric: MaterialMetric }) {
  return <p className={css.state} role={metric.state === 'failure' ? 'alert' : 'status'}>
    <strong>— — —</strong><span>{materialStateLabel(metric.state)}</span>
  </p>
}
/** 标准图标按钮保留完整业务名称、可访问名和提示。 */
function DetailButton({ metric, t, onDetails }: ViewProps & { readonly metric: MaterialMetric }) {
  const open = useCallback(() => { onDetails(metric) }, [metric, onDetails])
  return <Button size="sm" variant="toolbar" disabled={metric.state !== 'ready'}
    aria-label={`${t(`materialCenter.${metric.id}`)} · ${t('materialCenter.details')}`} title={t('materialCenter.details')}
    icon={<IconChevronRightOutlineRegular size={14} />} onClick={open} />
}
/** 顶部统计只显示业务数量，点击可核对相应台账条目。 */
export function MaterialKpis({ metrics, t, onDetails }: ViewProps & { readonly metrics: readonly MaterialMetric[] }) {
  return <div className={css.kpis}>{metrics.map(metric => <button type="button" key={metric.id} className={css.kpi}
    disabled={metric.state !== 'ready'} onClick={() => { onDetails(metric) }}>
    <span>{t(`materialCenter.${metric.id}`)}</span>
    {metric.state === 'ready' ? <strong>{materialValue(metric.value)}</strong>
      : <span className={css.state}><strong>— — —</strong>{materialStateLabel(metric.state)}</span>}
  </button>)}</div>
}
function MaterialChartCard({ metric, data, t, onDetails }: ViewProps & {
  readonly metric: MaterialMetric
  readonly data: MaterialSnapshot | undefined
}) {
  const spec = materialChart(metric, data, t)
  return <section className={css.card} data-wide={metric.id === 'arrivalTrend'}>
    <header><h2>{t(`materialCenter.${metric.id}`)}</h2><DetailButton metric={metric} t={t} onDetails={onDetails} /></header>
    <p className={css.hint}>{materialHint(metric.id, t)}</p>
    {metric.state !== 'ready' ? <ReadState metric={metric} />
      : metric.kind === 'bar' || metric.kind === 'donut' ? <MaterialDistribution metric={metric} data={data} t={t} onDetails={onDetails} />
        : metric.kind === 'units' ? <ChartHover><div className={css.unitGrid}>
          {metric.points.map(point => <div key={point.label} className={css.unitTile}
            data-chart-tip={`${materialValue(point.value)} ${point.label}`}>
            <strong>{materialValue(point.value)}</strong><span>{point.label}</span>
          </div>)}{metric.points.length === 0 && <p>{t('materialCenter.empty')}</p>}
        </div></ChartHover> : spec ? <div className={css.chart}><ChartView spec={spec} /></div>
          : <p className={css.empty}>{t('materialCenter.empty')}</p>}
    {metric.kind === 'line' && metric.state === 'ready' && metric.points.length > 0 && <ChartHover>
      <div className={css.legend}>{metric.points.slice(0, 8).map(point => <button type="button" key={point.label}
        data-chart-tip={`${materialPointLabel(metric, point.label, data, t)} · ${materialValue(point.value)}`}
        onClick={() => { onDetails({ ...metric, records: point.records }) }}>
        <span>{materialPointLabel(metric, point.label, data, t)}</span><strong>{materialValue(point.value)}</strong>
      </button>)}</div>
    </ChartHover>}
  </section>
}
/** 统计图与关注事项分区排列；风险区不拉高同行图表。 */
export function MaterialBoardView({ model, data, t, onDetails, onDrill }: ViewProps & {
  readonly model: MaterialBoard
  readonly data: MaterialSnapshot | undefined
  readonly onDrill?: ((metric: MaterialMetric) => void) | undefined
}) {
  return <div className={css.board}>
    {model.charts.map(metric => <MaterialChartCard key={metric.id} metric={metric} data={data} t={t} onDetails={onDetails} />)}
    <section className={`${css.card} ${css.attention}`}><h2>{t('materialCenter.attention')}</h2>
      {model.attention.map((metric) => {
        const drillable = materialRiskTarget(metric.id) !== undefined
        const label = t(`materialCenter.${metric.id}`)
        return <div key={metric.id} className={css.risk}>
          <div><h3>{label}</h3><p>{materialHint(metric.id, t)}</p>
            {metric.state !== 'ready' && <small>{materialStateLabel(metric.state)}</small>}</div>
          <strong>{metric.state === 'ready' ? materialValue(metric.value) : '— — —'}</strong>
          {drillable
            ? <button type="button" className={css.riskAction} disabled={metric.state !== 'ready' || onDrill === undefined}
              aria-label={`${label} · 在台账核对`} onClick={() => { onDrill?.(metric) }}>在台账核对</button>
            : <span className={css.riskState} aria-hidden="true" />}
        </div>
      })}
    </section>
  </div>
}
