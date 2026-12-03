/** 展示月度成本与所选月份的逐日分类曲线；仅消费已授权项目明细。 */
import { useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { loadBudgetPortfolio } from './budget-api.ts'
import { budgetCategoryChartPoints, financeAmount } from './budget-viewmodel.ts'
import { BudgetA2uiChart } from './budget-a2ui-chart.tsx'
import css from './budget.module.css'

type Series = { name: string; values: readonly bigint[] }
const colors = ['brand-primary', 'state-success-primary', 'state-warn-primary', 'state-error-primary', 'label-secondary']
const color = (i: number) => `var(--dsw-alias-${colors[i % colors.length]})`

function LinePlot({ labels, series, title, pick, chosen, angled = false }: { labels: string[]
  series: Series[]
  title: string
  angled?: boolean
  pick?: (key: string) => void
  chosen?: string | undefined }) {
  const [hover, setHover] = useState<string>()
  const [cursor, setCursor] = useState<{ x: number; y: number; flipX: boolean; flipY: boolean }>()
  function track(event: React.MouseEvent<SVGRectElement>, label: string) {
    const bounds = event.currentTarget.ownerSVGElement?.getBoundingClientRect()
    if (!bounds) return
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top
    setCursor({ x, y, flipX: x > bounds.width / 2, flipY: y > bounds.height / 2 })
    setHover(label)
  }
  const index = hover === undefined ? -1 : labels.indexOf(hover)
  if (!labels.length || !series.length) return null
  const numbers = series.flatMap(s => s.values.map(Number))
  const max = numbers.reduce((a, b) => Math.max(a, b), 1), min = numbers.reduce((a, b) => Math.min(a, b), 0)
  const x = (i: number) => labels.length === 1 ? 340 : 70 + i * 550 / (labels.length - 1)
  const y = (v: bigint) => 130 - 110 * (Number(v) - min) / (max - min)
  return <div className={css.plotBox} onMouseLeave={() => { setHover(undefined) }}>
    <svg viewBox={angled ? '0 0 660 215' : '0 0 660 160'} className={angled ? css.categoryPlot : css.plot} aria-label={title}>
      {[min, (min + max) / 2, max].map((v, i) => <g key={i}><text x="64" y={134 - 55 * i} textAnchor="end">
        {(v / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}</text>
      <line x1="70" x2="620" y1={130 - 55 * i} y2={130 - 55 * i} stroke="var(--work-line)" /></g>)}
      {index >= 0 && <line aria-hidden="true" x1={x(index)} x2={x(index)} y1="8" y2="130"
        stroke="var(--dsw-alias-label-secondary)" strokeDasharray="4 3" />}
      {series.map((s, index) => <g key={s.name} stroke={color(index)}><polyline fill="none" strokeWidth="2"
        strokeDasharray={index < colors.length ? undefined : '5 3'} points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} />
      {s.values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)}
        r={labels[i] === hover || labels[i] === chosen ? 5 : 3} fill={color(index)}>
        <title>{labels[i]} · {s.name} · {financeAmount(v)}</title></circle>)}</g>)}
      {labels.map((label, i) => <g key={label}>
        {(i % Math.ceil(labels.length / 7) === 0 || i === labels.length - 1) && <text x={x(i)} y={angled ? 145 : 153}
          transform={angled ? `rotate(-42 ${x(i)} 145)` : undefined}
          textAnchor={angled ? 'end' : 'middle'}>{angled && label.length > 9 ? label.slice(0, 8) + '…' : label}</text>}
        <rect role={pick ? 'button' : 'img'} aria-label={label} aria-pressed={pick ? chosen === label : undefined}
          tabIndex={0} x={i ? (x(i - 1) + x(i)) / 2 : 64} y="5"
          width={(i === labels.length - 1 ? 632 : (x(i) + x(i + 1)) / 2) - (i ? (x(i - 1) + x(i)) / 2 : 64)}
          height="150" fill="transparent" onMouseEnter={(e) => { track(e, label) }} onMouseMove={(e) => { track(e, label) }}
          onFocus={() => { setCursor(undefined); setHover(label) }}
          onBlur={() => { setHover(undefined) }} onClick={() => pick?.(label)}
          onKeyDown={(e) => { if (pick && ['Enter', ' '].includes(e.key)) { e.preventDefault(); pick(label) } }} />
      </g>)}
    </svg>
    {index >= 0 && <div className={css.plotTip} role="tooltip" style={cursor ? { left: cursor.x + (cursor.flipX ? -10 : 10),
      top: cursor.y + (cursor.flipY ? -8 : 8),
      transform: `translate(${cursor.flipX ? '-100%' : '0'}, ${cursor.flipY ? '-100%' : '0'})` } : { left: '35%' }}>
      <strong>{hover}</strong>{series.map(s => <span key={s.name}>{s.name} · {financeAmount(s.values[index])}</span>)}
    </div>}
  </div>
}

const costLabels = new Map<string, Parameters<WorkbenchT>[0]>([
  ['labor', 'budget.labor'], ['material', 'budget.material'], ['equipment', 'budget.equipment'],
  ['travel', 'budget.travel'], ['other', 'budget.otherCost'],
])

function costLabel(value: string, t: WorkbenchT) {
  const key = costLabels.get(value.toLowerCase())
  return key ? t(key) : value || t('budget.other')
}

/** 按交易日、支出类别汇总分；分类预算仅展示可与各项目控制总额核对的明细。 */
export function BudgetCharts({ rows, months, chosen, start, end, selectMonth, t }: {
  rows: Awaited<ReturnType<typeof loadBudgetPortfolio>>
  months: [string, bigint][]
  chosen: string | undefined
  start: string
  end: string
  selectMonth: (key: string) => void
  t: WorkbenchT
}) {
  const [hidden, setHidden] = useState<readonly string[]>([])
  const groups = new Map<string, Map<string, bigint>>(), budgets = new Map<string, bigint>()
  for (const row of rows) {
    for (const [raw, amount] of row.budget?.categories ?? []) {
      const key = raw.replace(/\s*\[[a-f0-9]{16,64}\]$/iu, '').trim() || t('budget.other')
      budgets.set(key, (budgets.get(key) ?? 0n) + amount)
    }
    for (const cost of row.cost?.costs ?? []) {
      if (!cost.date || cost.month !== chosen || (start && cost.date < start) || (end && cost.date > end)) continue
      const group = groups.get(cost.category) ?? new Map<string, bigint>()
      group.set(cost.date, (group.get(cost.date) ?? 0n) + cost.amount)
      groups.set(cost.category, group)
    }
  }
  const categories = [...budgets].sort(([a, x], [b, y]) => x === y ? a.localeCompare(b) : x > y ? -1 : 1)
  const visible = categories.filter(([name]) => !hidden.includes(name))
  const days = chosen ? Array.from({ length: new Date(Date.UTC(Number(chosen.slice(0, 4)), Number(chosen.slice(5)), 0)).getUTCDate() },
    (_, i) => chosen + '-' + String(i + 1).padStart(2, '0')).filter(d => (!start || d >= start) && (!end || d <= end)) : []
  const daily = [...groups].map(([name, group]) => ({ name: costLabel(name, t), values: days.map(day => group.get(day) ?? 0n) }))
  return <>
    <LinePlot labels={months.map(([key]) => key)} series={[{ name: t('budget.actual'), values: months.map(([, v]) => v) }]}
      title={t('budget.trend')} pick={selectMonth} chosen={chosen} />
    {chosen && <section className={css.detail}><h2>{t('budget.daily')} · {chosen}</h2>
      <div className={css.legend}>{daily.map((s, i) => <span key={s.name}><i style={{ background: color(i) }} />{s.name}
        {' · '}{financeAmount(s.values.reduce((a, b) => a + b, 0n))}</span>)}</div>
      <LinePlot labels={days.map(day => day.slice(-2))} series={daily} title={t('budget.daily')} /></section>}
    <section className={css.detail}><h2>{t('budget.categories')}</h2>
      {budgets.size > 0 && rows.every(row => row.budget && (row.budget.amount === null || row.budget.categories))
        ? <><fieldset className={css.categoryFilter}><legend>{t('budget.visible')}</legend>
          {categories.map(([name]) => <label key={name}><input type="checkbox" checked={!hidden.includes(name)}
            onChange={(e) => { const checked = e.currentTarget.checked
              setHidden(prev => checked ? prev.filter(key => key !== name) : [...prev, name])
            }} />{name}</label>)}
        </fieldset>{!visible.length && <small>{t('budget.selectCategory')}</small>}
        <BudgetA2uiChart points={budgetCategoryChartPoints(visible)} /></>
        : <small>{t('budget.noCategories')}</small>}</section>
  </>
}
