/** 采购图表纯展示：ECharts 趋势、SVG 环图和可点击排名，不请求数据。 */
import { useCallback } from 'react'
import { ChartHover } from '../../shared/ChartHover.tsx'
import { ChartView } from '../../charts/ChartView.tsx'
import type { ChartSpec } from '../../charts/ChartView.tsx'
import type { ProcurementT } from './model.ts'
import type { DashboardMetric, DashboardPoint } from './dashboard-model.ts'
import { dashboardLabel } from './dashboard-labels.ts'
import { procurementNumber } from './viewmodel.ts'
import css from './dashboard.module.css'

interface ChartProps {
  readonly metric: DashboardMetric
  readonly t: ProcurementT
  readonly onPoint: (point: DashboardPoint) => void
}

/** 统一图表容器绘制趋势，图内悬停显示数值并支持点击月份下钻。 */
export function MonthlyChart({ metric, t, onPoint }: ChartProps) {
  const points = metric.points ?? []
  const title = t(metric.amount ? 'purchaseBoard.gross' : 'purchaseBoard.count')
  const spec: ChartSpec | undefined = points.length ? metric.amount
    ? { kind: 'line', title, unit: '元', data: { labels: points.map(point => point.label),
      series: [{ name: title, values: points.map(point => point.value) }] } }
    : { kind: 'bar', title, unit: '单', stacked: false, data: { labels: points.map(point => point.label),
      series: [{ name: title, values: points.map(point => point.value) }] } } : undefined
  const openPoint = useCallback((index: number) => {
    const point = points[index]
    if (point) onPoint(point)
  }, [points, onPoint])
  return <div className={css.trend}>
    {spec && <div className={css.trendChart}><ChartView spec={spec} onDataClick={openPoint} /></div>}
  </div>
}

/** 环图和图例共享同一完整分母，可按状态下钻，零样本不绘制虚假完整圆环。 */
export function DistributionChart({ metric, t, onPoint }: ChartProps) {
  const points = metric.points ?? []
  const total = points.reduce((sum, point) => sum + point.value, 0)
  let offset = 0
  return <ChartHover><div className={css.distribution}>
    <svg viewBox="0 0 120 120" className={css.donut} role="img" aria-label={procurementNumber(total)}>
      <circle cx="60" cy="60" r="46" pathLength="100" className={css.ringBase} />
      {points.map((point, index) => {
        const length = total ? point.value / total * 100 : 0
        const start = offset; offset += length
        return <circle key={point.label} cx="60" cy="60" r="46" pathLength="100" transform="rotate(-90 60 60)"
          strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={-start} className={css.ring}
          data-chart-tip={`${dashboardLabel(point.label, metric.id, t)} · ${point.value} · ${total ? (point.value / total * 100).toFixed(1) : '—'}%`}
          style={{ stroke: `var(--purchase-series-${index % 5})` }}><title>{dashboardLabel(point.label, metric.id, t)} · {point.value}</title></circle>
      })}
      <text x="60" y="64" textAnchor="middle" className={css.ringText}>{procurementNumber(total)}</text>
    </svg>
    <div className={css.legend}>{points.map((point, index) => <button type="button" key={point.label}
      onClick={() => { onPoint(point) }} aria-label={`${dashboardLabel(point.label, metric.id, t)} ${point.value}`}
      data-chart-tip={`${dashboardLabel(point.label, metric.id, t)} · ${point.value} · ${total ? (point.value / total * 100).toFixed(1) : '—'}%`}>
      <i style={{ background: `var(--purchase-series-${index % 5})` }} />
      <span>{dashboardLabel(point.label, metric.id, t)}</span><b>{point.value}</b>
      <small>{total ? `${(point.value / total * 100).toFixed(1)}%` : '—'}</small>
    </button>)}</div>
  </div></ChartHover>
}

/** 排名保留完整集合用于比例分母，仅截取六个展示项。 */
export function RankingChart({ metric, t, onPoint }: ChartProps) {
  const points = metric.points ?? []
  const max = Math.max(1, ...points.map(point => point.value))
  const total = points.reduce((sum, point) => sum + point.value, 0)
  return <ChartHover><div className={css.rankings}>{points.slice(0, metric.id === 'conversion' ? points.length : 6).map(point =>
    <button type="button" key={point.label} onClick={() => { onPoint(point) }}
      data-chart-tip={`${dashboardLabel(point.label, metric.id, t)} · ${procurementNumber(point.value, metric.amount)}`}>
      <span>{dashboardLabel(point.label, metric.id, t)}</span>
      <span className={css.track}><i style={{ width: `${point.value / max * 100}%` }} /></span>
      <strong>{procurementNumber(point.value, metric.amount)}</strong>
      {metric.id !== 'conversion' && <small>{total ? `${(point.value / total * 100).toFixed(1)}%` : '—'}</small>}
    </button>)}</div></ChartHover>
}
