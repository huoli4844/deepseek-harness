/** 财务中心纯展示：项目投入与财务单据分开呈现，缺失公司财务口径有明确提示。 */
import { Button, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useMemo, type ReactNode } from 'react'
import { ChartView } from '../../charts/ChartView.tsx'
import type { ChartSpec } from '../../charts/model.ts'
import type { FinanceBoard, FinanceDetailId, FinanceMetric, FinanceSeries } from './model.ts'
import { financeMoney } from './presentation.ts'
import { FinanceDashboardPanels } from './FinanceDashboardPanels.tsx'
import { FinanceBudgetCategories } from './FinanceBudgetCategories.tsx'
import { CompactOverview } from '../../shared/CompactOverview.tsx'
import css from './finance-center.module.css'

const names: Readonly<Record<FinanceMetric['id'] | FinanceSeries['id'], string>> = {
  contractAmount: '项目合同总额', budget: '项目预算总额', cost: '项目实际成本', contracts: '合同份数', invoices: '发票单数', requests: '付款申请单数',
  revenue: '公司营业收入', cash: '公司现金流', profit: '公司利润', costTrend: '月度项目成本',
  invoiceTrend: '月度发票单数', projectComparison: '项目预算与成本',
  contractTrend: '合同金额趋势', paymentTrend: '已付申请金额趋势',
}
const hints: Readonly<Record<FinanceSeries['id'], string>> = {
  costTrend: '按成本交易月份汇总，单位：元', invoiceTrend: '按发票日期统计单数，不代表实际收款',
  projectComparison: '按预算排序展示前十个项目；差额＝预算－成本。点击图例可显示或隐藏曲线，单位：元',
  contractTrend: '按合同创建月份汇总，单位：元', paymentTrend: '按已付款申请日期汇总，单位：元',
}
const statuses = { loading: '正在加载', denied: '权限受限', failure: '读取失败，请刷新重试',
  missing: '部分字段缺失或数据不完整', unsupported: '公司级口径待接入', ready: '已就绪' } as const

export function FinanceScreen({ board, loading, onDetails, contractLedger, actions }: {
  readonly board: FinanceBoard
  readonly loading: boolean
  readonly onDetails: (id: FinanceDetailId) => void
  readonly contractLedger?: ReactNode
  readonly actions?: ReactNode
}) {
  const detailActions = useMemo(() => new Map(board.charts.map(item =>
    [item.id, () => { onDetails(item.id) }])), [board.charts, onDetails])
  return <><CompactOverview actions={actions}><div className={css.kpis}>{board.metrics.filter(item =>
    !['revenue', 'cash', 'profit'].includes(item.id)).map(item => <button type="button" className={css.kpi} key={item.id}
    disabled={item.state !== 'ready'} aria-label={`查看${names[item.id]}明细`} title={names[item.id]}
    onClick={() => { onDetails(item.id) }}>
    <span>{names[item.id]}</span><strong>{item.state === 'ready'
      ? item.unit === 'yuan' ? financeMoney(item.value) : item.value?.toLocaleString('zh-CN')
      : '— — —'}</strong>{item.state !== 'ready' && <small>{statuses[item.state]}</small>}
  </button>)}</div></CompactOverview>
  <div className={css.scroll}><FinanceDashboardPanels board={board} onDetails={onDetails} />
    <div className={css.grid}>{board.charts.filter(item =>
      !['contractTrend', 'paymentTrend'].includes(item.id)).map((item) => {
      const spec: ChartSpec | undefined = item.state === 'ready' && item.labels.length && item.series.length
        ? { kind: 'line', title: names[item.id],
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
    })}</div><div className={css.unavailable} role="status">公司营业收入、现金流、利润、应收账款账龄与回款率：
      公司级统计口径待接入</div>
    <FinanceBudgetCategories board={board} />
    {contractLedger}</div></>
}
