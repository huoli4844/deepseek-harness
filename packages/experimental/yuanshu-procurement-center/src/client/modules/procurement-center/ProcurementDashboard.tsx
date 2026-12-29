/** 全局采购面板展示：独立图表与风险卡，状态由模型决定，不发起网络请求。 */
import { useCallback } from 'react'
import { Button, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ProcurementLedgerRoute, ProcurementT } from './model.ts'
import type { DashboardMetric, DashboardModel, DashboardPoint, ProcurementRecord, ProcurementPeriod } from './dashboard-model.ts'
import { DASHBOARD_TITLES, dashboardLabel } from './dashboard-labels.ts'
import { procurementNumber } from './viewmodel.ts'
import { DistributionChart, MonthlyChart, RankingChart } from './DashboardCharts.tsx'
import css from './dashboard.module.css'

/** 保留加载、受限、失败与缺契约区别；未知状态不能显示零。 */
export function DashboardState({ metric, t }: { readonly metric: DashboardMetric; readonly t: ProcurementT }) {
  if (metric.state === 'ready') return null
  const key = metric.state === 'loading' ? 'purchase.loading' : metric.state === 'denied' ? 'purchase.denied'
    : metric.state === 'unsupported' ? 'purchaseBoard.unsupported' : metric.state === 'incomplete' ? 'purchaseBoard.incomplete' : 'purchase.failed'
  return <p className={css.notice} role={metric.state === 'loading' ? 'status' : 'alert'}>{t(key)}</p>
}

interface Props {
  readonly period?: ProcurementPeriod
  readonly model: DashboardModel
  readonly t: ProcurementT
  readonly onDetails: (title: string, rows: readonly ProcurementRecord[]) => void
  /** 风险项可跳转到对应业务台账继续筛选。 */
  readonly onOpenLedger?: ((route: ProcurementLedgerRoute) => void) | undefined
}

interface CardProps {
  readonly metric: DashboardMetric
  readonly t: ProcurementT
  readonly onDetails: (title: string, rows: readonly ProcurementRecord[]) => void
}

const RISK_ROUTES: Readonly<Record<string, ProcurementLedgerRoute>> = {
  approvalAging: { tab: 'sourcing', sub: 'requisitions', status: 'pending', statusLabel: '待审批' },
  draftAging: { tab: 'sourcing', sub: 'requisitions', status: 'draft', statusLabel: '草稿' },
  dueSoon: { tab: 'orders', sub: 'orders' },
  overdueRisk: { tab: 'orders', sub: 'orders' },
  pendingSupplier: { tab: 'suppliers', sub: 'records', status: 'pending', statusLabel: '待准入' },
  unawarded: { tab: 'sourcing', sub: 'comparisons' },
}

const KPI_NOTES: Readonly<Record<string, string>> = {
  netAmount: 'purchaseBoard.netAmountNote', toBeConverted: 'purchaseBoard.toBeConvertedNote',
  delivery: 'purchaseBoard.deliveryNote', pendingSupplier: 'purchaseBoard.pendingSupplierNote',
}

function stateKey(metric: DashboardMetric): string {
  return metric.state === 'loading' ? 'purchase.loading' : metric.state === 'denied' ? 'purchase.denied'
    : metric.state === 'unsupported' ? 'purchaseBoard.unsupported' : metric.state === 'incomplete' ? 'purchaseBoard.incomplete' : 'purchase.failed'
}

function KpiCard({ metric, t, onDetails }: CardProps) {
  const title = t(DASHBOARD_TITLES[metric.id] ?? 'purchaseBoard.unknown')
  const value = metric.state !== 'ready' ? '— — —'
    : metric.percent ? (metric.value === undefined ? '— — —' : `${metric.value.toFixed(1)}%`)
      : procurementNumber(metric.value, metric.amount)
  const detail = metric.state !== 'ready' ? t(stateKey(metric))
    : metric.percent && metric.value === undefined ? t('purchaseBoard.noSampleKpi')
      : t(KPI_NOTES[metric.id] ?? 'purchaseBoard.riskNote')
  const open = useCallback(() => { onDetails(title, metric.rows) }, [onDetails, title, metric.rows])
  return <button type="button" className={css.kpi} disabled={metric.state !== 'ready'}
    aria-label={`${title} · ${t('purchaseBoard.detail')}`} onClick={open}>
    <span>{title}</span><strong>{value}</strong><small>{detail}</small>
  </button>
}

function MetricCard({ metric, title, t, onDetails }: CardProps & { readonly title: string }) {
  const open = useCallback((rows: readonly ProcurementRecord[], suffix = '') => {
    onDetails(`${title}${suffix ? ` · ${suffix}` : ''}`, rows)
  }, [onDetails, title])
  const openRows = useCallback(() => { open(metric.rows) }, [open, metric.rows])
  const openPoint = useCallback((point: DashboardPoint) => {
    open(point.rows, dashboardLabel(point.label, metric.id, t))
  }, [open, metric.id, t])
  const openMonth = useCallback((point: DashboardPoint) => { open(point.rows, point.label) }, [open])
  const note = metric.id === 'monthlyAmount' ? 'purchaseBoard.amountNote' : metric.id === 'monthlyCount' ? 'purchaseBoard.countNote'
    : metric.id === 'conversion' ? 'purchaseBoard.conversionNote' : metric.id === 'delivery' ? 'purchaseBoard.deliveryNote'
      : metric.amount ? 'purchaseBoard.rankNote' : metric.id === 'orderStatus' ? 'purchaseBoard.statusNote'
        : metric.id === 'urgency' ? 'purchaseBoard.urgencyNote' : 'purchaseBoard.approvalNote'
  return <section className={`${css.card} ${metric.id.startsWith('monthly') || metric.id === 'materialTop' ? css.wide : ''}`}>
    <header><h2>{title}</h2><Button size="sm" variant="toolbar" disabled={metric.state !== 'ready'}
      aria-label={`${title} · ${t('purchaseBoard.detail')}`} title={t('purchaseBoard.detail')}
      icon={<IconChevronRightOutlineRegular size={14} />} onClick={openRows} /></header>
    <p>{t(note)}</p>
    <DashboardState metric={metric} t={t} />
    {metric.state === 'ready' && (metric.percent ? <div className={css.rate}>
      <strong>{metric.value === undefined ? '— — —' : `${metric.value.toFixed(1)}%`}</strong>
      <span>{metric.value === undefined ? t('purchaseBoard.noSample') : t('purchaseBoard.sample', {
        count: metric.denominator ?? 0, excluded: metric.excluded ?? 0,
      })}</span>
      {(metric.denominator ?? 0) > 0 && <DistributionChart metric={metric} t={t} onPoint={openPoint} />}
    </div> : metric.id.startsWith('monthly') ? <MonthlyChart metric={metric} t={t} onPoint={openMonth} />
      : ['orderStatus', 'approval', 'urgency'].includes(metric.id)
        ? <DistributionChart metric={metric} t={t} onPoint={openPoint} />
        : <RankingChart metric={metric} t={t} onPoint={openPoint} />)}
    {metric.state === 'ready' && metric.points?.length === 0 && !metric.percent && <p>{t('purchaseBoard.empty')}</p>}
  </section>
}

function RiskRow({ metric, t, onDetails, onOpenLedger }: CardProps & {
  readonly onOpenLedger?: ((route: ProcurementLedgerRoute) => void) | undefined
}) {
  const title = t(DASHBOARD_TITLES[metric.id] ?? 'purchaseBoard.unknown')
  const route = RISK_ROUTES[metric.id]
  const open = useCallback(() => { onDetails(title, metric.rows) }, [onDetails, title, metric.rows])
  const openLedger = useCallback(() => { if (route !== undefined) onOpenLedger?.(route) }, [onOpenLedger, route])
  return <div className={css.risk}>
    <div><span>{title}</span><DashboardState metric={metric} t={t} /></div>
    <strong>{metric.state === 'ready' ? procurementNumber(metric.value) : '— — —'}</strong>
    {route !== undefined && onOpenLedger !== undefined && <button type="button" className={css.riskLedger}
      aria-label={`${title} · 去台账`} title="在对应业务台账中查看" onClick={openLedger}>去台账</button>}
    <Button size="sm" variant="toolbar" disabled={metric.state !== 'ready'}
      aria-label={`${title} · ${t('purchaseBoard.detail')}`} title={t('purchaseBoard.detail')}
      icon={<IconChevronRightOutlineRegular size={14} />} onClick={open} />
  </div>
}

/** 仅描述正式统计口径，避免以示意漏斗或无样本百分比误导领导判断。 */
export function ProcurementDashboard({ model, t, onDetails, onOpenLedger, period = 'six-months' }: Props) {
  return <div className={css.dashboard}>
    <section className={css.kpis} aria-label={t('purchaseBoard.kpis')}>
      {model.kpis.map(kpi => <KpiCard key={kpi.id} metric={kpi} t={t} onDetails={onDetails} />)}
    </section>
    <div className={css.grid}>
      {model.metrics.map((metric) => {
        const title = t(period === 'year' && metric.id === 'monthlyAmount' ? 'purchaseBoard.annualAmount'
          : period === 'year' && metric.id === 'monthlyCount' ? 'purchaseBoard.annualCount'
            : DASHBOARD_TITLES[metric.id] ?? 'purchaseBoard.unknown')
        return <MetricCard key={metric.id} metric={metric} title={title} t={t} onDetails={onDetails} />
      })}
      <section className={`${css.card} ${css.wide}`}>
        <header><h2>{t('purchaseBoard.risks')}</h2></header><p>{t('purchaseBoard.riskNote')}</p>
        {model.risks.map(metric => <RiskRow key={metric.id} metric={metric} t={t} onDetails={onDetails}
          onOpenLedger={onOpenLedger} />)}
      </section>
    </div>
    <p className={css.scope}>{t('purchaseBoard.unit')}</p>
  </div>
}
