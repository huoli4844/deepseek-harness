/** A2UI v1.0 预算分类图试点：只渲染已汇总的数据，不读取业务接口或执行写入。 */
import { useEffect, useMemo, useState } from 'react'
import { A2uiSurface, createComponentImplementation } from '@a2ui/react'
import { Catalog, MessageProcessor } from '@a2ui/web_core'
import { z } from 'zod'
import css from './budget.module.css'

/** 单个分类的数据及原始金额展示值。 */
export interface BudgetChartPoint {
  readonly label: string
  readonly value: number
  readonly display: string
}

const chartApi = {
  name: 'BudgetCategoryChart',
  schema: z.object({ points: z.array(z.object({ label: z.string(), value: z.number().finite(), display: z.string() })) }),
  allowedParents: ['Surface'],
}

const Chart = createComponentImplementation(chartApi, ({ props }) => {
  const [hover, setHover] = useState<number>()
  const [cursor, setCursor] = useState<{ x: number; y: number }>()
  const points = props.points
  if (!points.length) return null
  const values = points.map(point => point.value)
  const low = Math.min(0, ...values), high = Math.max(1, ...values)
  const spread = high - low || 1
  const x = (index: number) => points.length === 1 ? 330 : 72 + 548 * index / (points.length - 1)
  const y = (value: number) => 130 - 105 * (value - low) / spread
  const track = (event: React.MouseEvent<SVGRectElement>, index: number) => {
    const bounds = event.currentTarget.ownerSVGElement?.getBoundingClientRect()
    setCursor({ x: event.clientX - (bounds?.left ?? 0), y: event.clientY - (bounds?.top ?? 0) })
    setHover(index)
  }
  return <div className={css.plotBox} onMouseLeave={() => { setHover(undefined) }}>
    <svg className={css.categoryPlot} viewBox="0 0 660 215" role="img" aria-label={points.map(point => `${point.label} ${point.display}`).join('，')}>
      <line x1="70" x2="620" y1="130" y2="130" stroke="var(--dsw-alias-border-l4)" />
      {hover !== undefined && <line x1={x(hover)} x2={x(hover)} y1="20" y2="130"
        stroke="var(--dsw-alias-label-secondary)" strokeDasharray="4 3" />}
      <polyline fill="none" stroke="var(--dsw-alias-brand-primary)" strokeWidth="2"
        points={points.map((point, index) => `${x(index)},${y(point.value)}`).join(' ')} />
      {points.map((point, index) => <g key={`${point.label}-${index}`}>
        <circle cx={x(index)} cy={y(point.value)} r={hover === index ? 5 : 3} fill="var(--dsw-alias-brand-primary)">
          <title>{point.label} · {point.display}</title>
        </circle>
        <text x={x(index)} y="148" transform={`rotate(-42 ${x(index)} 148)`} textAnchor="end">
          {point.label.length > 9 ? `${point.label.slice(0, 8)}…` : point.label}
        </text>
        <rect x={index ? (x(index - 1) + x(index)) / 2 : 65} y="15"
          width={(index === points.length - 1 ? 630 : (x(index) + x(index + 1)) / 2) - (index ? (x(index - 1) + x(index)) / 2 : 65)}
          height="135" fill="transparent" tabIndex={0} role="img" aria-label={point.label}
          onMouseEnter={(event) => { track(event, index) }} onMouseMove={(event) => { track(event, index) }}
          onFocus={() => { setCursor(undefined); setHover(index) }} onBlur={() => { setHover(undefined) }} />
      </g>)}
    </svg>
    {hover !== undefined && <div className={css.plotTip} role="tooltip"
      style={cursor ? { left: cursor.x + 10, top: cursor.y + 10 } : undefined}>
      <strong>{points[hover]?.label}</strong><span>{points[hover]?.display}</span>
    </div>}
  </div>
})

const chartCatalog = new Catalog('https://starpivot.cn/a2ui/budget-chart/v1', '1.0', [Chart], [])

/** 用固定目录生成独立 v1.0 界面；仅接受已授权的分类汇总。 */
export function BudgetA2uiChart({ points }: { readonly points: readonly BudgetChartPoint[] }) {
  const { processor, surface } = useMemo(() => {
    const processor = new MessageProcessor([chartCatalog])
    processor.processMessages([{ version: '1.0', createSurface: {
      surfaceId: 'budget-category-chart', catalogId: chartCatalog.id,
      components: [{ id: 'root', component: 'BudgetCategoryChart', points: [...points] }],
    } }])
    return { processor, surface: processor.getSurface('budget-category-chart') }
  }, [points])
  useEffect(() => () => { processor.dispose() }, [processor])
  return surface ? <A2uiSurface surface={surface} /> : null
}
