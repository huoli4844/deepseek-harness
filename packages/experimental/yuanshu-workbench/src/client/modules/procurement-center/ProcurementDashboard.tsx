/** 全局采购面板展示：独立图表与风险卡，状态由模型决定，不发起网络请求。 */
import { Button, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { WorkbenchT } from '../../app/page-api.ts'
import type { DashboardMetric, DashboardModel, ProcurementRecord, ProcurementPeriod } from './dashboard-model.ts'
import { DASHBOARD_TITLES, dashboardLabel } from './dashboard-labels.ts'
import { procurementNumber } from './viewmodel.ts'
import { DistributionChart, MonthlyChart, RankingChart } from './DashboardCharts.tsx'
import css from './dashboard.module.css'

/** 保留加载、受限、失败与缺契约区别；未知状态不能显示零。 */
export function DashboardState({ metric, t }: { readonly metric: DashboardMetric; readonly t: WorkbenchT }) {
  if (metric.state === 'ready') return null
  const key = metric.state === 'loading' ? 'purchase.loading' : metric.state === 'denied' ? 'purchase.denied'
    : metric.state === 'unsupported' ? 'purchaseBoard.unsupported' : metric.state === 'incomplete' ? 'purchaseBoard.incomplete' : 'purchase.failed'
  return <p className={css.notice} role={metric.state === 'loading' ? 'status' : 'alert'}>{t(key)}</p>
}

interface Props {
  readonly period?: ProcurementPeriod
  readonly model: DashboardModel
  readonly t: WorkbenchT
  readonly onDetails: (title: string, rows: readonly ProcurementRecord[]) => void
}

/** 仅描述正式统计口径，避免以示意漏斗或无样本百分比误导领导判断。 */
export function ProcurementDashboard({ model, t, onDetails, period = 'six-months' }: Props) {
  return <div className={css.dashboard}>
    <div className={css.grid}>
      {model.metrics.map((metric) => {
        const title = t(period === 'year' && metric.id === 'monthlyAmount' ? 'purchaseBoard.annualAmount'
          : period === 'year' && metric.id === 'monthlyCount' ? 'purchaseBoard.annualCount'
            : DASHBOARD_TITLES[metric.id] ?? 'purchaseBoard.unknown')
        const open = (rows: readonly ProcurementRecord[], suffix = '') => { onDetails(`${title}${suffix ? ` · ${suffix}` : ''}`, rows) }
        const note = metric.id === 'monthlyAmount' ? 'purchaseBoard.amountNote' : metric.id === 'monthlyCount' ? 'purchaseBoard.countNote'
          : metric.id === 'conversion' ? 'purchaseBoard.conversionNote' : metric.id === 'delivery' ? 'purchaseBoard.deliveryNote'
            : metric.amount ? 'purchaseBoard.rankNote' : metric.id === 'orderStatus' ? 'purchaseBoard.statusNote'
              : metric.id === 'urgency' ? 'purchaseBoard.urgencyNote' : 'purchaseBoard.approvalNote'
        return <section key={metric.id} className={`${css.card} ${metric.id.startsWith('monthly') || metric.id === 'materialTop' ? css.wide : ''}`}>
          <header><h2>{title}</h2><Button size="sm" variant="toolbar" disabled={metric.state !== 'ready'}
            aria-label={`${title} · ${t('purchaseBoard.detail')}`} title={t('purchaseBoard.detail')}
            icon={<IconChevronRightOutlineRegular size={14} />} onClick={() => { open(metric.rows) }} /></header>
          <p>{t(note)}</p>
          <DashboardState metric={metric} t={t} />
          {metric.state === 'ready' && (metric.percent ? <div className={css.rate}>
            <strong>{metric.value === undefined ? '— — —' : `${metric.value.toFixed(1)}%`}</strong>
            <span>{metric.value === undefined ? t('purchaseBoard.noSample') : t('purchaseBoard.sample', {
              count: metric.denominator ?? 0, excluded: metric.excluded ?? 0,
            })}</span>
            {(metric.denominator ?? 0) > 0 && <DistributionChart metric={metric} t={t}
              onPoint={(point) => { open(point.rows, dashboardLabel(point.label, metric.id, t)) }} />}
          </div> : metric.id.startsWith('monthly') ? <MonthlyChart metric={metric} t={t} onPoint={(point) => { open(point.rows, point.label) }} />
            : ['orderStatus', 'approval', 'urgency'].includes(metric.id)
              ? <DistributionChart metric={metric} t={t}
                onPoint={(point) => { open(point.rows, dashboardLabel(point.label, metric.id, t)) }} />
              : <RankingChart metric={metric} t={t}
                onPoint={(point) => { open(point.rows, dashboardLabel(point.label, metric.id, t)) }} />)}
          {metric.state === 'ready' && metric.points?.length === 0 && !metric.percent && <p>{t('purchaseBoard.empty')}</p>}
        </section>
      })}
      <section className={`${css.card} ${css.wide}`}>
        <header><h2>{t('purchaseBoard.risks')}</h2></header><p>{t('purchaseBoard.riskNote')}</p>
        {model.risks.map(metric => <div className={css.risk} key={metric.id}>
          <div><span>{t(DASHBOARD_TITLES[metric.id] ?? 'purchaseBoard.unknown')}</span><DashboardState metric={metric} t={t} /></div>
          <strong>{metric.state === 'ready' ? procurementNumber(metric.value) : '— — —'}</strong>
          <Button size="sm" variant="toolbar" disabled={metric.state !== 'ready'}
            aria-label={`${t(DASHBOARD_TITLES[metric.id] ?? 'purchaseBoard.unknown')} · ${t('purchaseBoard.detail')}`}
            title={t('purchaseBoard.detail')} icon={<IconChevronRightOutlineRegular size={14} />} onClick={() => {
              onDetails(t(DASHBOARD_TITLES[metric.id] ?? 'purchaseBoard.unknown'), metric.rows)
            }} />
        </div>)}
      </section>
    </div>
    <p className={css.scope}>{t('purchaseBoard.unit')}</p>
  </div>
}
