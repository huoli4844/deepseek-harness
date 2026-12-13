/** 经营趋势按北京自然月展示，可对照任一有历史记录的年份与上一年。 */
import { ChartHover } from '../../shared/ChartHover.tsx'
import { useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import { HISTORY_KEYS, type History, type MonthlyHistory } from './model.ts'
import css from './business-analysis.module.css'

function points(data: MonthlyHistory, year: number, cutoff: string) {
  const first = Object.keys(data.months).sort()[0]
  return Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`
    if (!first || key < first || key >= cutoff) return null
    return data.months[key] ?? (data.excluded ? null : 0)
  })
}

function Lines({ current, prior, title, year, compare }: {
  current: readonly (number | null)[]
  prior: readonly (number | null)[]
  title: string
  year: number
  compare: number
}) {
  const values = [...current, ...prior].filter((v): v is number => v !== null)
  const high = Math.max(...values, 1), low = Math.min(...values, 0)
  const x = (i: number) => 54 + i * 28
  const y = (v: number) => 92 - (v - low) / (high - low) * 77
  return <ChartHover><svg viewBox="0 0 380 116" className={css.plot} role="img" aria-label={title}>
    {[high, (high + low) / 2, low].map(v => <g key={v}>
      <line x1="53" x2="362" y1={y(v)} y2={y(v)} stroke="var(--dsw-alias-border-l4)" />
      <text x="49" y={y(v) + 3} textAnchor="end">{Intl.NumberFormat(undefined, { notation: 'compact' }).format(v)}</text></g>)}
    {current.map((_, i) => <text key={i} x={x(i)} y="110" textAnchor="middle">{i + 1}</text>)}
    {[prior, current].map((series, line) => <g key={line} className={line ? css.selectedLine : css.priorLine}>
      {series.map((v, i) => {
        if (v === null) return null
        const prev = series[i - 1]
        return <g key={i}>{typeof prev === 'number' && <line x1={x(i - 1)} x2={x(i)} y1={y(prev)} y2={y(v)}
          stroke="currentColor" strokeWidth="2" strokeDasharray={line ? undefined : '4 3'} />}
        <circle cx={x(i)} cy={y(v)} r="3" fill="currentColor"><title>{line ? year : compare}-{i + 1} · {v.toLocaleString()}</title></circle></g>
      })}
    </g>)}
    {current.map((value, i) => <rect key={`hit-${i}`} x={40 + i * 28} y="10" width="28" height="88"
      fill="transparent" tabIndex={0} data-chart-tip={`${year}-${String(i + 1).padStart(2, '0')} · ${value === null ? '— — —' : value.toLocaleString()}\n${compare}-${String(i + 1).padStart(2, '0')} · ${prior[i] == null ? '— — —' : prior[i].toLocaleString()}`} />)}
  </svg></ChartHover>
}

/** 首屏直接展示授权经营数据的月度变化和同比。 */
export function AnnualTrends({ history, t }: {
  readonly history: History | undefined
  readonly t: WorkbenchT
}) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date()).slice(0, 7)
  const thisYear = Number(today.slice(0, 4))
  const [selected, select] = useState(thisYear)
  const [comparison, setComparison] = useState<number>()
  const compare = comparison === undefined || comparison === selected ? selected - 1 : comparison
  const recorded = Object.values(history ?? {}).flatMap(s => Object.keys(s.months).map(m => Number(m.slice(0, 4))))
  const years = new Set([thisYear, thisYear - 1, ...recorded])
  return <div className={css.annual}><header className={css.toolbar}><h2>{t('businessAnalysis.annual')}</h2>
    <div className={css.trendActions}><label>{t('businessAnalysis.year')} <select value={selected} onChange={(e) =>{  select(Number(e.target.value)) }}>
      {[...years].filter(y => y <= thisYear).sort((a, b) => b - a).map(y => <option key={y}>{y}</option>)}</select></label></div></header>
  <label>{t('businessAnalysis.compareYear')} <select value={compare} onChange={(e) =>{  setComparison(Number(e.target.value)) }}>
    {[...new Set([...years, compare])].filter(y => y !== selected && y <= thisYear).sort((a, b) => b - a)
      .map(y => <option key={y}>{y}</option>)}</select></label>
  <p>{t('businessAnalysis.comparison')} · {selected} / {compare}</p>
  <div className={css.trends}>{HISTORY_KEYS.map((key) => {
    const data = history?.[key], title = t(`businessAnalysis.history.${key}`)
    const current = data ? points(data, selected, today) : [], prior = data ? points(data, compare, today) : []
    const visible = [...current, ...prior].some(v => v !== null)
    const pairs = current.flatMap((v, i) => v !== null && typeof prior[i] === 'number' ? [[v, prior[i]] as const] : [])
    const change = pairs.reduce((sum, [a, b]) => sum + a - b, 0)
    const base = pairs.reduce((sum, [, b]) => sum + b, 0)
    return <section key={key}><h2>{title}</h2>
      {visible ? <Lines current={current} prior={prior} title={title} year={selected} compare={compare} /> :
        <p>{t(history === undefined ? 'businessAnalysis.loading' : data ? 'businessAnalysis.noPeriod' : 'businessAnalysis.trendMissing')}</p>}
      {pairs.length > 0 && <small>{t('businessAnalysis.matchedDelta')} · {pairs.length} · {change > 0 ? '+' : ''}{change.toLocaleString()}{base > 0 ? ` (${(100 * change / base).toFixed(1)}%)` : ''}</small>}
      {!!data?.excluded && <p>{t('businessAnalysis.excluded')} · {data.excluded}</p>}
    </section>
  })}</div></div>
}
