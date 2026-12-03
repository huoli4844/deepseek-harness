/** 编排多项目与交易日期筛选，图表使用当前员工授权的财务数据。 */
import { useEffect, useRef, useState } from 'react'
import type { WorkbenchT } from '../../app/page-api.ts'
import { loadBudgetPortfolio } from './budget-api.ts'
import { budgetFigures, financeAmount } from './budget-viewmodel.ts'
import { BudgetCharts } from './BudgetCharts.tsx'
import css from './budget.module.css'

/** 默认选择全部项目，按选定项目汇总累计指标，按日期显示期间成本。 */
export function BudgetCostScreen({ t }: { readonly t: WorkbenchT }) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof loadBudgetPortfolio>>>()
  const [projects, setProjects] = useState<readonly [string, string][]>([])
  const picker = useRef<HTMLDetailsElement>(null)
  const [query, setQuery] = useState('')
  useEffect(() => {
    const closeOutside = (event: Event) => {
      if (picker.current?.open && event.target instanceof Node && !picker.current.contains(event.target)) picker.current.open = false
    }
    document.addEventListener('pointerdown', closeOutside, true)
    document.addEventListener('click', closeOutside, true)
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true)
      document.removeEventListener('click', closeOutside, true)
    }
  }, [])
  const matches = projects.filter(([code, name]) => (code + ' ' + name).toLowerCase().includes(query.trim().toLowerCase()))
  const [month, selectMonth] = useState('')
  const [failed, setFailed] = useState(false), [revision, retry] = useState(0)
  const [excluded, exclude] = useState<readonly string[]>([])
  const [start, setStart] = useState(''), [end, setEnd] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    setProjects([]); setRows(undefined); setFailed(false)
    void loadBudgetPortfolio(controller.signal, (list) => {
      if (!controller.signal.aborted) setProjects(list)
    }).then((data) => { if (!controller.signal.aborted) setRows(data) },
      () => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [revision])
  const selected = (rows ?? []).filter(row => !excluded.includes(row.code))
  const figures = budgetFigures(selected, start, end)
  const invalid = !!(start && end && start > end)
  const months = figures.trend.months
  const chosen = months.some(([key]) => key === month) ? month : months.at(-1)?.[0]
  return <div className={css.screen}>
    <div className={css.filters}>
      <details ref={picker} onToggle={(e) => { if (!e.currentTarget.open) setQuery('') }}
        onKeyDown={(e) => { if (e.key === 'Escape' && picker.current) { picker.current.open = false; picker.current.querySelector('summary')?.focus() } }}>
        <summary>{t('budget.projects')} · {projects.filter(([code]) => !excluded.includes(code)).length}/{projects.length}</summary>
        <div className={css.options}>
          <input type="search" aria-label={t('budget.search')} placeholder={t('budget.search')} value={query}
            onChange={e => setQuery(e.target.value)} />
          {!matches.length && <small>{t('budget.empty')}</small>}
          <label><input type="checkbox" checked={projects.length > 0 && projects.every(([code]) => !excluded.includes(code))}
            onChange={e => exclude(e.target.checked ? [] : projects.map(([code]) => code))} />{t('budget.all')}</label>
          {matches.map(([code, name]) => <label key={code}><input type="checkbox" checked={!excluded.includes(code)}
            onChange={() => exclude(old => old.includes(code) ? old.filter(item => item !== code) : [...old, code])} />
          {name} · {code}</label>)}
        </div>
      </details>
      <label>{t('budget.start')} <input type="date" value={start} max={end || undefined} onChange={e => setStart(e.target.value)} /></label>
      <label>{t('budget.end')} <input type="date" value={end} min={start || undefined} onChange={e => setEnd(e.target.value)} /></label>
      <button type="button" onClick={() => { exclude([]); setStart(''); setEnd('') }}>{t('budget.reset')}</button>
    </div>
    {(failed || figures.costFailed || figures.budgetFailed) && <div role="alert">
      {failed || figures.budgetFailed ? t('budget.budgetError') : ''} {failed || figures.costFailed ? t('budget.costError') : ''}
      <button onClick={() => retry(n => n + 1)}>{t('registration.retry')}</button></div>}
    {!rows && !failed && <small role="status">{t('registration.loading')}</small>}
    {rows && !selected.length && <small>{t(rows.length ? 'budget.select' : 'budget.empty')}</small>}
    <section className={css.panel}><h2>{t('budget.cumulative')}</h2>
      <div className={css.figures}>{([
        ['budget.amount', figures.planned], ['budget.committed', figures.committed], ['budget.forecast', figures.forecast],
        ['budget.actual', figures.actual], ['budget.balance', figures.balance],
      ] as const).map(([key, value]) => <div key={key}><span>{t(key)}</span><strong>{financeAmount(value)}</strong></div>)}</div>
    </section>
    <section className={css.trend}><h2>{t('budget.trend')}</h2>
      {invalid ? <small role="alert">{t('budget.invalid')}</small> : <>
        {(start || end) && <p>{t('budget.period')} · {financeAmount(figures.period)}</p>}
        <BudgetCharts rows={selected} months={months} chosen={chosen} selectMonth={selectMonth} start={start} end={end} t={t} />
        {!months.length && rows && <small>{t(figures.costFailed ? 'budget.costError' : 'budget.noMonths')}</small>}
        {!!figures.undated.undatedCount && <small>{t(start || end ? 'budget.excluded' : 'budget.undated',
          { count: figures.undated.undatedCount, amount: financeAmount(figures.undated.undatedAmount) })}</small>}
      </>}
    </section>
  </div>
}
