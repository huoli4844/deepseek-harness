/** 采购图表纯展示：SVG趋势和环图、可点击条形排名，不请求数据、不持有业务状态。 */
import { ChartHover } from '../../shared/ChartHover.tsx'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { DashboardMetric, DashboardPoint } from './dashboard-model.ts'
import { dashboardLabel } from './dashboard-labels.ts'
import { procurementNumber } from './viewmodel.ts'
import css from './dashboard.module.css'

interface ChartProps {
  readonly metric: DashboardMetric
  readonly t: WorkbenchT
  readonly onPoint: (point: DashboardPoint) => void
}

/** 以精确金额显示趋势标签，非零小金额不缩放成零万元。 */
export function MonthlyChart({ metric, t, onPoint }: ChartProps) {
  const points = metric.points ?? []
  const max = Math.max(1, ...points.map(point => point.value))
  const x = (i: number) => points.length <= 1 ? 250 : 35 + i * 430 / (points.length - 1)
  const y = (v: number) => 112 - v / max * 90
  return <ChartHover><div className={css.trend}>
    <svg viewBox="0 0 500 140" role="img" aria-label={t(metric.amount ? 'purchaseBoard.gross' : 'purchaseBoard.count')}>
      <line x1="25" x2="485" y1="112" y2="112" className={css.baseline} />
      {metric.amount && <polyline points={points.map((point, i) => `${x(i)},${y(point.value)}`).join(' ')} className={css.line} />}
      {points.map((point, i) => <g key={point.label}>
        {metric.amount ? <circle cx={x(i)} cy={y(point.value)} r="4" className={css.dot} />
          : <rect x={x(i) - Math.min(40, 330 / Math.max(1, points.length)) / 2} y={y(point.value)}
            width={Math.min(40, 330 / Math.max(1, points.length))}
            height={Math.max(point.value > 0 ? 1 : 0, 112 - y(point.value))} className={css.dot} />}
        <text x={x(i)} y="134" textAnchor="middle">{point.label.slice(5)}</text>
        <rect x={i === 0 ? 20 : (x(i - 1) + x(i)) / 2} y="8"
          width={(i === points.length - 1 ? 485 : (x(i) + x(i + 1)) / 2) - (i === 0 ? 20 : (x(i - 1) + x(i)) / 2)}
          height="108" fill="transparent" tabIndex={0} role="button"
          aria-label={`${point.label} · ${procurementNumber(point.value, metric.amount)}`}
          data-chart-tip={`${point.label}\n${t(metric.amount ? 'purchaseBoard.gross' : 'purchaseBoard.count')} · ${procurementNumber(point.value, metric.amount)}`}
          onClick={() => { onPoint(point) }} onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onPoint(point) }
          }} />
      </g>)}
    </svg>
    <div className={css.months} style={{ gridTemplateColumns: `repeat(${Math.max(1, points.length)}, minmax(0, 1fr))` }}>
      {points.map(point => <button type="button" key={point.label} onClick={() => { onPoint(point) }}
        data-chart-tip={`${point.label} · ${procurementNumber(point.value, metric.amount)}`}>
        <span>{point.label}</span><strong>{procurementNumber(point.value, metric.amount)}</strong>
      </button>)}</div>
  </div></ChartHover>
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
