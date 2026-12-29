/** 财务分析纯展示：消费分析视图模型，复用统一图表容器与明细下钻入口。 */
import { Button, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useCallback } from 'react'
import { ChartView } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceAnalysisBoard, FinanceAnalysisChart, FinanceAnalysisDistribution, FinanceAnalysisDrill,
  FinanceAnalysisMetric } from './finance-analysis-model.ts'
import { financeAnalysisChartSpec, financeAnalysisDonutSpec } from './finance-chart-spec.ts'
import type { FinanceDetailId } from './model.ts'
import css from './finance-center.module.css'

function MetricCard({ metric, onDetails }: {
  readonly metric: FinanceAnalysisMetric
  readonly onDetails: (id: FinanceDetailId) => void
}) {
  const body = <>
    <header>
      <span>{metric.label}</span>
      <span className={css.gradeBadge} data-grade={metric.grade}>{metric.stateLabel}</span>
    </header>
    <strong>{metric.value}{metric.unit === undefined || metric.value === '— — —' ? '' : ` ${metric.unit}`}</strong>
    <small>{metric.sourceLabel}{metric.hint === undefined ? '' : ` · ${metric.hint}`}</small>
  </>
  if (metric.detailId !== undefined && metric.state === 'ready') {
    const detailId = metric.detailId
    return <button type="button" className={css.analysisMetric} aria-label={`查看${metric.label}明细`}
      onClick={() => { onDetails(detailId) }}>{body}</button>
  }
  return <article className={css.analysisMetric} data-grade={metric.grade}>{body}</article>
}

function DetailButton({ label, disabled, onOpen }: {
  readonly label: string
  readonly disabled: boolean
  readonly onOpen: () => void
}) {
  const open = useCallback(() => { onOpen() }, [onOpen])
  return <Button size="sm" variant="toolbar" disabled={disabled} aria-label={`查看${label}明细`} title="查看明细"
    icon={<IconChevronRightOutlineRegular size={14} />} onClick={open} />
}

function ChartCard({ chart, onDetails }: {
  readonly chart: FinanceAnalysisChart
  readonly onDetails: (id: FinanceDetailId) => void
}) {
  const spec = financeAnalysisChartSpec(chart)
  const open = useCallback(() => { onDetails(chart.detailId) }, [onDetails, chart.detailId])
  return <section className={css.card} aria-label={chart.title}>
    <header>
      <h2>{chart.title}</h2>
      <DetailButton label={chart.title} disabled={chart.state !== 'ready'} onOpen={open} />
    </header>
    <p>{chart.hint}</p>
    {spec !== undefined ? <div className={css.chart}><ChartView spec={spec} /></div>
      : <div className={css.state} role={chart.state === 'failure' ? 'alert' : 'status'}>
        {chart.state === 'ready' ? '暂无记录' : `${chart.stateLabel} · ${chart.sourceLabel}`}
      </div>}
  </section>
}

function DistributionCard({ item, onDetails }: {
  readonly item: FinanceAnalysisDistribution
  readonly onDetails: (id: FinanceDetailId) => void
}) {
  const spec = financeAnalysisDonutSpec(item)
  const open = useCallback(() => { onDetails(item.id) }, [onDetails, item.id])
  return <section className={css.card} aria-label={item.title}>
    <header>
      <h2>{item.title}</h2>
      <DetailButton label={item.title} disabled={item.state !== 'ready'} onOpen={open} />
    </header>
    <p>{item.hint}</p>
    {spec !== undefined ? <div className={css.chart}><ChartView spec={spec} /></div>
      : <div className={css.state} role={item.state === 'failure' ? 'alert' : 'status'}>
        {item.state === 'ready' ? '暂无记录' : `${item.stateLabel} · ${item.sourceLabel}`}
      </div>}
  </section>
}

/** 展示财务分析指标、趋势与分布图表、关注项及下钻入口。 */
export function FinanceAnalysisView({ model, onDetails, onDrill }: {
  readonly model: FinanceAnalysisBoard
  readonly onDetails: (id: FinanceDetailId) => void
  readonly onDrill?: ((target: FinanceAnalysisDrill) => void) | undefined
}) {
  return <div className={css.workbench}>
    <div className={css.analysisMetrics} aria-label="财务分析指标">
      {model.metrics.map(metric => <MetricCard key={metric.id} metric={metric} onDetails={onDetails} />)}
    </div>
    <div className={css.analysisGrid}>
      {model.charts.map(chart => <ChartCard key={chart.id} chart={chart} onDetails={onDetails} />)}
      {model.distributions.map(item => <DistributionCard key={item.id} item={item} onDetails={onDetails} />)}
    </div>
    <section className={css.card} aria-label="财务关注项">
      <header><h2>需要关注</h2><span>按当前可见数据统计</span></header>
      <div className={css.attention}>
        {model.attention.map((item) => {
          const drill = item.drill
          const canDrill = drill !== undefined && item.state === 'ready' && onDrill !== undefined
          const body = <>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.stateLabel} · {item.sourceLabel} · {item.hint}
              {canDrill && <span className={css.attentionLink}>查看明细</span>}</small>
          </>
          return canDrill
            ? <button type="button" key={item.id} className={css.attentionRow} title="查看对应明细"
              onClick={() => { onDrill(drill) }}>{body}</button>
            : <div key={item.id} className={css.attentionRow}>{body}</div>
        })}
      </div>
    </section>
    <p className={css.scope}>{model.note}</p>
  </div>
}
