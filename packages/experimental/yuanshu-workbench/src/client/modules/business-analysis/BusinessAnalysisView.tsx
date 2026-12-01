/** 经营驾驶舱展示签约变化、项目盈利和现金缺口，仅消费员工授权范围内的投影。 */
import type { WorkbenchT } from '../../app/page-api.ts'
import type { OperatingSnapshot, PortfolioMetric, PortfolioSnapshot } from './model.ts'
import { AnnualTrends } from './AnnualTrends.tsx'
import type { History } from './model.ts'
import css from './business-analysis.module.css'

/** 展示完整月签约趋势与截至当前的项目组合快照。 */
export function BusinessAnalysisView({ t, history, values, snapshot, operating, loading, unavailable,
  onRefresh, onProjects, openDomain }: {
  readonly history?: History | undefined
  readonly t: WorkbenchT
  readonly values: Readonly<Record<PortfolioMetric, string>>
  readonly snapshot: PortfolioSnapshot
  readonly operating: OperatingSnapshot | undefined
  readonly loading: boolean
  readonly unavailable: boolean
  readonly onRefresh: () => void
  readonly onProjects: () => void
  readonly openDomain: (view: 'organization' | 'customer-resources' | 'supplier-management') => void
}) {
  const months = operating?.salesMonths
  const latest = months?.at(-1), previous = months?.at(-2)
  const money = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 })
  const delta = latest && previous ? latest.amount - previous.amount : undefined
  const budget = snapshot?.budgetTotal, cost = snapshot?.actualCost
  const used = budget !== undefined && budget > 0 && cost !== undefined ? cost / budget * 100 : undefined
  const metric = (key: PortfolioMetric) => <div className={css.line} key={key}><span>{t(`businessAnalysis.portfolio.${key}`)}</span><b>{values[key]}</b></div>
  return <div className={css.page}>
    <header className={css.toolbar}><span>{t('businessAnalysis.boardScope')}</span>
      <button type="button" disabled={loading} onClick={onRefresh}>{t('businessAnalysis.refresh')}</button></header>
    <main className={css.body} aria-busy={loading}>
      {(loading || unavailable) && <p role="status">{t(loading ? 'businessAnalysis.loading' : 'businessAnalysis.unavailable')}</p>}
      <AnnualTrends t={t} history={history} />
      <div className={css.kpis}>
        <article><span>{t('businessAnalysis.funds')}</span><strong>{values.margin}</strong>
          <small>{t('businessAnalysis.portfolio.marginRate')} · {values.marginRate}</small></article>
        <article><span>{t('businessAnalysis.deliveryTitle')}</span><strong>{values.active}</strong>
          <small>{t('businessAnalysis.portfolio.active')} · {t('businessAnalysis.portfolio.completed')} {values.completed}</small></article>
        <article><span>{t('businessAnalysis.people')}</span><strong>{values.laborHours}</strong>
          <small>{t('businessAnalysis.hours')}</small></article>
        <article><span>{t('businessAnalysis.relationships')}</span><strong>{operating?.customerRecords ?? '—'}</strong>
          <small>{t('businessAnalysis.customerCount')}</small></article>
        <article><span>{t('businessAnalysis.resources')}</span><strong>{operating?.supplierRecords ?? '—'}</strong>
          <small>{t('businessAnalysis.supplierCount')}</small></article>
      </div>
      <div className={css.panels}>
        <section><header><h2>{t('businessAnalysis.people')}</h2>
          <button type="button" onClick={() => { openDomain('organization') }}>{t('businessAnalysis.open.people')}</button></header>
        {metric('laborHours')}
        <div className={css.line}><span>{t('businessAnalysis.accounts')}</span><b>{operating?.userRecords ?? '—'}</b></div>
        <div className={css.line}><span>{t('businessAnalysis.operations.tasks')}</span><b>{operating?.taskRecords ?? '—'}</b></div>
        </section>
        <section><header><h2>{t('businessAnalysis.relationships')}</h2>
          <button type="button" onClick={() => { openDomain('customer-resources') }}>{t('businessAnalysis.open.relationships')}</button></header>
        <div className={css.line}><span>{t('businessAnalysis.customerCount')}</span><b>{operating?.customerRecords ?? '—'}</b></div>
        <div className={css.line}><span>{t('businessAnalysis.contactsGap')}</span><b>{operating?.missingContacts ?? '—'}</b></div>
        <p>{t('businessAnalysis.contactsRule')}</p>
        <footer>{t('businessAnalysis.latest')} <b>{latest ? money(latest.amount) : '—'}</b></footer>
        </section>
        <section><header><h2>{t('businessAnalysis.resources')}</h2>
          <button type="button" onClick={() => { openDomain('supplier-management') }}>{t('businessAnalysis.open.resources')}</button></header>
        {(['supplierRecords', 'pendingSuppliers', 'materialRecords', 'inventoryRecords', 'workCenters'] as const).map(key =>
          <div className={css.line} key={key}><span>{t(`businessAnalysis.resource.${key}`)}</span><b>{operating?.[key] ?? '—'}</b></div>)}
        </section>
        <section><header><h2>{t('businessAnalysis.delivery')}</h2><button type="button" onClick={onProjects}>{t('businessAnalysis.openProjects')}</button></header>
          <p>{t('businessAnalysis.portfolioPeriod')}</p>
          {(['contracts', 'cost', 'margin', 'committed'] as const).map(metric)}
          <div className={css.line}><span>{t('businessAnalysis.utilization')}</span><b>{used === undefined ? '—' : used.toFixed(1) + '%'}</b></div>
          <footer>{t('businessAnalysis.remaining')} <b>{cost === undefined || budget === undefined ? '—' : money(budget - cost)}</b></footer>
        </section>
        <section><header><h2>{t('businessAnalysis.liquidity')}</h2></header>
          {(['invoiced', 'paid'] as const).map(metric)}
          {(['receipts', 'cash'] as const).map(key => <div className={css.line} key={key}><span>{t(`businessAnalysis.topic.${key}`)}</span><b>—</b></div>)}
          <p>{t('businessAnalysis.cashNote')}</p>
        </section>
        <section><header><h2>{t('businessAnalysis.review')}</h2></header>
          <div className={css.line}><span>{t('businessAnalysis.operations.risks')}</span><b>{operating?.riskRecords ?? '—'}</b></div>
          {operating?.riskRecords !== undefined && operating.riskRecords > 0 && <p>{t('businessAnalysis.riskAction')}</p>}
          {used !== undefined && used > 100 && <p>{t('businessAnalysis.budgetAction')}</p>}
          {(operating?.missingContacts ?? 0) > 0 && <p>{t('businessAnalysis.contactAction')} · {operating?.missingContacts}</p>}
          {(operating?.pendingSuppliers ?? 0) > 0 && <p>{t('businessAnalysis.supplyAction')} · {operating?.pendingSuppliers}</p>}
          {delta !== undefined && delta < 0 && <p>{t('businessAnalysis.salesAction')}</p>}
          <div className={css.line}><span>{t('businessAnalysis.topic.revenue')}</span><b>—</b></div>
          <div className={css.line}><span>{t('businessAnalysis.topic.profit')}</span><b>—</b></div>
          <p>{t('businessAnalysis.profitNote')}</p>
        </section>
      </div>
    </main>
  </div>
}
