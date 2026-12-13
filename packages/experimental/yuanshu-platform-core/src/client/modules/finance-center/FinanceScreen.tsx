/** 财务中心纯展示：项目投入与财务单据分开呈现，缺失公司财务口径有明确提示。 */
import { Button, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useMemo, useState, type ReactNode } from 'react'
import { ChartView } from '../../charts/ChartView.tsx'
import type { ChartSpec } from '../../charts/model.ts'
import type { FinanceBoard, FinanceDetailId, FinanceMetric, FinanceSeries } from './model.ts'
import { financeMoney } from './presentation.ts'
import { ExpenditurePanel } from './ExpenditurePanel.tsx'
import type { ExpenditureBoard } from './expenditure-model.ts'
import { FinanceDecisionScreen } from './FinanceDecisionScreen.tsx'
import { financeDecisionBoard } from './decision-viewmodel.ts'
import type { FinanceDecisionBoard } from './decision-model.ts'
import { financeMonths } from './dates.ts'
import { FinanceDashboardPanels } from './FinanceDashboardPanels.tsx'
import { FinanceBudgetCategories } from './FinanceBudgetCategories.tsx'
import { CompactOverview } from '../../shared/CompactOverview.tsx'
import { ManagementTabs } from '../../shared/management/ManagementTabs.tsx'
import css from './finance-center.module.css'
import styles from '../../shared/management/management.module.css'

const names: Readonly<Record<FinanceMetric['id'] | FinanceSeries['id'], string>> = {
  contractAmount: '项目合同总额', budget: '项目预算总额', cost: '项目实际成本', contracts: '合同份数', invoices: '发票单数', requests: '付款申请单数',
  revenue: '公司营业收入', cash: '公司现金流', profit: '公司利润', invoiceTrend: '月度发票单数', projectComparison: '项目预算与成本',
  contractTrend: '合同金额趋势', paymentTrend: '已付申请金额趋势',
}
const hints: Readonly<Record<FinanceSeries['id'], string>> = {
  invoiceTrend: '按发票日期统计单数，不代表实际收款',
  projectComparison: '按预算排序展示前十个项目；差额＝预算－成本。点击图例可显示或隐藏曲线，单位：元',
  contractTrend: '按合同创建月份汇总，单位：元', paymentTrend: '按已付款申请日期汇总，单位：元',
}
const statuses = { loading: '正在加载', denied: '权限受限', failure: '读取失败，请刷新重试',
  missing: '部分字段缺失或数据不完整', unsupported: '公司级口径待接入', ready: '已就绪' } as const

export function FinanceScreen({ board, loading, onDetails, actions, decision, toolbar, expenditure }: {
  readonly expenditure?: ExpenditureBoard
  readonly toolbar?: ReactNode
  readonly decision?: FinanceDecisionBoard
  readonly board: FinanceBoard
  readonly loading: boolean
  readonly onDetails: (id: FinanceDetailId) => void
  readonly actions?: ReactNode
}) {
  const [tab, setTab] = useState('overview')
  const detailActions = useMemo(() => new Map(board.charts.map(item =>
    [item.id, () => { onDetails(item.id) }])), [board.charts, onDetails])
  const management = decision ?? financeDecisionBoard(board, financeMonths(new Date()).at(-1) ?? '')
  return <><div className={styles.heading}><ManagementTabs label="财务中心信息范围" value={tab} onChange={setTab} items={[
    { id: 'overview', label: '管理概览' }, { id: 'expenditure', label: '本月支出' },
    { id: 'budget', label: '预算与成本' }, { id: 'documents', label: '合同与单据' },
  ]} />{toolbar}</div><div className={css.scroll} role="tabpanel" aria-label={{ overview: '管理概览', expenditure: '本月支出', budget: '预算与成本', documents: '合同与单据' }[tab]} key={tab}>
    <p className={css.scope}>{tab === 'budget' ? '项目预算与累计成本比较'
      : tab === 'expenditure' ? '已登记支出、已批准待支出与经营费用参考；按右侧所选期间统计'
        : tab === 'documents' ? '合同与单据为当前状态；趋势按所选期间'
          : `${management.month} 已登记项目成本；预算风险与审批金额为当前快照`}</p>
    {tab === 'overview' && <>
      <CompactOverview actions={actions}><div className={css.kpis}>{board.metrics.filter(item =>
        !['revenue', 'cash', 'profit'].includes(item.id)).map(item => <button type="button" className={css.kpi} key={item.id}
        disabled={item.state !== 'ready'} aria-label={`查看${names[item.id]}明细`} title={names[item.id]}
        onClick={() => { onDetails(item.id) }}>
        <span>{names[item.id]}</span><strong>{item.state === 'ready'
          ? item.unit === 'yuan' ? financeMoney(item.value) : item.value?.toLocaleString('zh-CN')
          : '— — —'}</strong>{item.state !== 'ready' && <small>{statuses[item.state]}</small>}
      </button>)}</div></CompactOverview>
      <FinanceDecisionScreen board={management} section="overview" /></>}
    {tab === 'expenditure' && (expenditure ? <ExpenditurePanel board={expenditure} />
      : <div className={css.state} role="status">支出数据尚未就绪</div>)}
    {tab === 'documents' && <>
      <FinanceDashboardPanels board={board} onDetails={onDetails} />
    </>}
    {(tab === 'budget' || tab === 'documents') && <div className={css.grid}>{board.charts.filter(item =>
      (tab === 'budget' ? ['projectComparison'] : ['invoiceTrend']).includes(item.id)).map((item) => {
      const spec: ChartSpec | undefined = item.state === 'ready' && item.labels.length && item.series.length
        ? { kind: 'combo', compact: true, lineSeries: item.series.map(series => series.name), title: names[item.id],
          unit: item.id === 'invoiceTrend' ? '单' : '元',
          data: { labels: [...item.labels], series: item.series.map(series => ({ name: series.name,
            values: [...series.values] })) } } : undefined
      return <section className={css.card} key={item.id} data-wide={item.id === 'projectComparison'}
        data-project-chart={item.id === 'projectComparison'}>
        <header><h2>{names[item.id]}</h2><Button size="sm" variant="toolbar" disabled={item.state !== 'ready'}
          aria-label={`查看${names[item.id]}明细`} title="查看明细" icon={<IconChevronRightOutlineRegular size={14} />}
          onClick={detailActions.get(item.id)} /></header><p>{hints[item.id]}</p>
        {spec ? <div className={css.chart}><ChartView spec={spec} /></div>
          : <div className={css.state} role={item.state === 'failure' ? 'alert' : 'status'}>
            {loading ? '正在加载' : item.state === 'ready' ? '暂无记录' : statuses[item.state]}</div>}
      </section>
    })}</div>}
    {tab === 'overview' && <div className={css.unavailable} role="status">公司营业收入、现金流、利润、应收账款账龄与回款率：
      公司级统计口径待接入</div>}
    {tab === 'budget' && <FinanceBudgetCategories board={board} />}
  </div></>
}
