/** 物资分布纯展示：横向分类条与无外侧标签的环图，复用悬停能力，不访问后台或持有业务状态。 */
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ChartHover } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialMetric, MaterialSnapshot } from './model.ts'
import { materialPointLabel, materialValue } from './presentation.ts'
import { distributionRows } from './distribution-viewmodel.ts'
import css from './material-distribution.module.css'

/** 分类名称只出现一次，全部分组可滚动查看；点击复用已有明细入口。 */
export function MaterialDistribution({ metric, data, t, onDetails }: {
  readonly metric: MaterialMetric
  readonly data: MaterialSnapshot | undefined
  readonly t: WorkbenchT
  readonly onDetails: (metric: MaterialMetric) => void
}) {
  const model = distributionRows(metric.points)
  if (!model.total) return <p className={css.empty}>{t('materialCenter.empty')}</p>
  const donut = metric.kind === 'donut'
  return <ChartHover><div className={css.distribution} data-donut={donut}>
    {donut && <svg viewBox="0 0 120 120" className={css.donut} role="img" aria-label={t(`materialCenter.${metric.id}`)}>
      {model.rows.map(row => <circle key={row.point.label} cx="60" cy="60" r="46" pathLength="100"
        transform="rotate(-90 60 60)" strokeDasharray={`${row.share} ${100 - row.share}`} strokeDashoffset={-row.offset}
        className={css.ring} style={{ stroke: `var(--material-series-${row.index % 6})` }}
        data-chart-tip={`${materialPointLabel(metric, row.point.label, data, t)} · ${materialValue(row.point.value)} · ${row.percent}`} />)}
      <text x="60" y="64" textAnchor="middle" className={css.total}>{materialValue(model.total)}</text>
    </svg>}
    <div className={css.rows}>{model.rows.map((row) => {
      const name = materialPointLabel(metric, row.point.label, data, t)
      return <button type="button" key={row.point.label} className={css.row}
        aria-label={`${name} ${materialValue(row.point.value)} ${row.percent}`}
        data-chart-tip={`${name} · ${materialValue(row.point.value)} · ${row.percent}`}
        onClick={() => { onDetails({ ...metric, records: row.point.records }) }}>
        {donut && <i className={css.swatch} style={{ background: `var(--material-series-${row.index % 6})` }} />}
        <span className={css.name}>{name}</span><strong>{materialValue(row.point.value)}</strong><small>{row.percent}</small>
        {!donut && <span className={css.track}><i style={{ width: `${row.width}%` }} /></span>}
      </button>
    })}</div>
  </div></ChartHover>
}
