/** 财务运营总览：参考经营驾驶舱布局，用真实财务指标、图表与待办组成卡片式首页。 */
import type { ReactNode } from 'react'
import {
  IconCheckCircleOutlineRegular,
  IconChevronRightOutlineRegular,
  IconClockOutlineRegular,
  IconFilesDiffOutlineRegular,
  IconWarningTriangleOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { ChartView } from '../../charts/ChartView.tsx'
import type { FinanceAnalysisBoard, FinanceAnalysisMetric } from './finance-analysis-model.ts'
import { financeAnalysisChartSpec, financeAnalysisDonutSpec } from './finance-chart-spec.ts'
import type { FinanceDetailId } from './model.ts'
import type { FinanceQueue, FinanceTabId } from './finance-queue-model.ts'
import css from './finance-center.module.css'

const QUICK_LABELS: readonly { readonly filter: 'payments' | 'invoices' | 'projects' | 'payroll'; readonly label: string }[] = [
  { filter: 'payments', label: '付款' },
  { filter: 'invoices', label: '发票' },
  { filter: 'projects', label: '项目' },
  { filter: 'payroll', label: '工资' },
]

const SUMMARY_IDS = new Set(['contractAmount', 'budget', 'cost', 'requests', 'invoices', 'contracts'])

const KPI_ICONS: Readonly<Record<string, ReactNode>> = {
  pending: <IconClockOutlineRegular size={18} aria-hidden />,
  approved: <IconCheckCircleOutlineRegular size={18} aria-hidden />,
  overBudget: <IconWarningTriangleOutlineRegular size={18} aria-hidden />,
  unpaidInvoices: <IconFilesDiffOutlineRegular size={18} aria-hidden />,
}

function attentionTone(id: string, grade: string): 'danger' | 'warn' | 'info' | 'muted' {
  if (grade === 'C') return 'muted'
  if (id === 'incompleteProjects') return 'warn'
  return 'info'
}

function MetricTile({ metric, onDetails }: {
  readonly metric: FinanceAnalysisMetric
  readonly onDetails: (id: FinanceDetailId) => void
}) {
  const content = <>
    <span>{metric.label}</span>
    <strong>{metric.value}{metric.unit === undefined || metric.value === '— — —' ? '' : ` ${metric.unit}`}</strong>
    <small>{metric.stateLabel} · {metric.sourceLabel}</small>
  </>
  if (metric.detailId !== undefined && metric.state === 'ready') {
    const detailId = metric.detailId
    return <button type="button" className={css.dashMetric} data-grade={metric.grade}
      onClick={() => { onDetails(detailId) }}>{content}</button>
  }
  return <article className={css.dashMetric} data-grade={metric.grade}>{content}</article>
}

/**
 * 渲染财务运营总览：KPI、趋势、风险、分布、待办摘要与快捷入口。
 * @param props - 财务分析模型、待办队列与下钻/页签跳转回调。
 * @returns 财务运营总览卡片网格。
 */
export function FinanceOverviewView({ model, queue, onDetails, onOpenTab, onOpenAnalysis }: {
  readonly model: FinanceAnalysisBoard
  readonly queue: FinanceQueue
  readonly onDetails: (id: FinanceDetailId) => void
  readonly onOpenTab: (tab: FinanceTabId) => void
  readonly onOpenAnalysis?: (() => void) | undefined
}) {
  const primaryChart = model.charts.find(chart => chart.id === 'contractTrend')
    ?? model.charts.find(chart => chart.state === 'ready') ?? model.charts[0]
  const chartSpec = primaryChart === undefined ? undefined : financeAnalysisChartSpec(primaryChart)
  const risks = model.attention.filter(item => item.id !== 'pendingRequests' && item.id !== 'overBudget')
  const summary = model.metrics.filter(metric => SUMMARY_IDS.has(metric.id))
  const donuts = ['contractStatuses', 'invoiceStatuses'].flatMap((id) => {
    const item = model.distributions.find(entry => entry.id === id)
    return item === undefined ? [] : [item]
  })
  const preview = queue.items.slice(0, 5)
  return <section className={css.financeDashboard} aria-label="财务运营总览">
    <div className={css.dashIntro}>
      <div>
        <h2>财务运营总览</h2>
      </div>
    </div>
    <div className={css.dashKpis} aria-label="财务关键指标">
      {queue.kpis.map(kpi => <article key={kpi.key} className={css.dashKpi} data-tone={kpi.tone}>
        <span className={css.dashKpiIcon} aria-hidden>{KPI_ICONS[kpi.key] ?? <IconFilesDiffOutlineRegular size={18} aria-hidden />}</span>
        <div className={css.dashKpiBody}>
          <span>{kpi.label}</span>
          <strong>{kpi.value}</strong>
          <small>{kpi.detail}</small>
        </div>
      </article>)}
    </div>
    <div className={css.dashWideGrid}>
      <section className={css.dashCard} aria-label="财务趋势">
        <header>
          <div><h2>{primaryChart?.title ?? '财务趋势'}</h2><span>{primaryChart?.hint ?? '暂无趋势数据'}</span></div>
          {primaryChart !== undefined && <button type="button" className={css.dashLink}
            disabled={primaryChart.state !== 'ready'} onClick={() => { onDetails(primaryChart.detailId) }}>
            查看明细<IconChevronRightOutlineRegular size={14} aria-hidden />
          </button>}
        </header>
        {chartSpec !== undefined ? <div className={css.dashChart}><ChartView spec={chartSpec} /></div>
          : <p className={css.state} role={primaryChart?.state === 'failure' ? 'alert' : 'status'}>
            {primaryChart?.state === 'ready' ? '暂无记录' : primaryChart?.stateLabel ?? '趋势数据待加载'}
          </p>}
      </section>
      <section className={css.dashCard} aria-label="财务风险预警">
        <header><div><h2>财务风险预警</h2><span>按当前可见数据统计</span></div></header>
        <ul className={css.dashRiskList}>
          {risks.map(item => <li key={item.id} className={css.dashRisk} data-tone={attentionTone(item.id, item.grade)}>
            <span className={css.dashRiskTag}>{item.grade === 'C' ? '待接入' : '关注'}</span>
            <div><strong>{item.label}</strong><small>{item.hint}</small></div>
            <b>{item.value}</b>
          </li>)}
        </ul>
        {queue.notices.length > 0 && <p className={css.dashNotice}>
          数据状态：{queue.notices.map(notice => `${notice.label}${notice.state === 'denied' ? '受限' : notice.state === 'failure' ? '读取失败' : '待读取'}`).join('、')}
        </p>}
      </section>
    </div>
    <div className={css.dashThreeGrid}>
      <section className={css.dashCard} aria-label="财务指标摘要">
        <header><div><h2>财务指标摘要</h2><span>指标按档位与来源展示</span></div></header>
        <div className={css.dashMetricGrid}>
          {summary.map(metric => <MetricTile key={metric.id} metric={metric} onDetails={onDetails} />)}
        </div>
      </section>
      {donuts.map((item) => {
        const spec = financeAnalysisDonutSpec(item)
        return <section key={item.id} className={css.dashCard} aria-label={item.title}>
          <header>
            <div><h2>{item.title}</h2><span>{item.hint}</span></div>
            <button type="button" className={css.dashLink} disabled={item.state !== 'ready'}
              onClick={() => { onDetails(item.id) }}>查看明细<IconChevronRightOutlineRegular size={14} aria-hidden /></button>
          </header>
          {spec !== undefined ? <div className={css.dashChartSmall}><ChartView spec={spec} /></div>
            : <p className={css.state} role={item.state === 'failure' ? 'alert' : 'status'}>
              {item.state === 'ready' ? '暂无记录' : `${item.stateLabel} · ${item.sourceLabel}`}
            </p>}
        </section>
      })}
    </div>
    <div className={css.dashBottomGrid}>
      <section className={css.dashCard} aria-label="财务待办概览">
        <header><div><h2>财务待办事项</h2><span>待办明细与证据链在下方完整展示</span></div></header>
        <div className={css.dashCounts}>
          {QUICK_LABELS.map(item => <div key={item.filter} className={css.dashCount}>
            <span>{item.label}</span><strong>{queue.counts[item.filter]}</strong>
          </div>)}
        </div>
        {preview.length > 0 && <ul className={css.dashTodoList}>
          {preview.map(item => <li key={item.id} className={css.dashTodoRow}>
            <span className={css.dashTodoTitle}>{item.title}</span>
            <span className={css.queueTag} data-tone={item.statusTone}>{item.status}</span>
            {item.amount !== undefined && <b className={css.dashTodoAmount}>{item.amount}</b>}
          </li>)}
        </ul>}
      </section>
      <section className={css.dashCard} aria-label="财务快捷入口">
        <header><div><h2>快捷入口</h2><span>按当前权限进入相关页签</span></div></header>
        <div className={css.dashQuickGrid}>
          <button type="button" className={css.dashQuick} onClick={() => { onOpenTab('documents') }}>单据台账</button>
          <button type="button" className={css.dashQuick} onClick={() => { onOpenTab('budget') }}>项目预算与成本</button>
          <button type="button" className={css.dashQuick} onClick={() => { onOpenTab('expenditure') }}>支出与工资</button>
          {onOpenAnalysis !== undefined && <button type="button" className={css.dashQuick}
            onClick={() => { onOpenAnalysis() }}>财务分析</button>}
        </div>
        <p className={css.dashNotice}>公司级营收、利润、现金流、应收账龄与回款率按 C 类待接入展示，不由单据金额推算。</p>
      </section>
    </div>
  </section>
}
