/** 财务参考看板区块：趋势、结构、类型与关注项采用不同的图形语义。 */
import { Button, IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useCallback, type ReactNode } from 'react'
import { ChartView } from '../../charts/ChartView.tsx'
import type { ChartSpec } from '../../charts/model.ts'
import type { FinanceBoard, FinanceBucket, FinanceDetailId, FinanceSeries, FinanceState } from './model.ts'
import { financeMoney } from './presentation.ts'
import css from './finance-center.module.css'

const stateText: Readonly<Record<FinanceState, string>> = { loading: '正在加载', ready: '暂无记录',
  denied: '权限受限', failure: '读取失败，请刷新重试', missing: '数据字段不完整', unsupported: '口径待接入' }
const labels: Readonly<Record<string, string>> = {
  active: '执行中', draft: '草稿', completed: '已完成', closed: '已关闭', terminated: '已终止', void: '已作废',
  pending: '待审批', approved: '已审批', paid: '已付款', rejected: '已驳回', unpaid: '未付款',
  purchase: '采购', sales: '销售', service: '服务', engineering: '工程', outsourcing: '外包',
  lease: '租赁', other: '其他', unspecified: '未填写',
}
function label(key: string): string { return labels[key] ?? key }

function Panel({ title, hint, id, disabled, children, onDetails, wide }: {
  readonly title: string
  readonly hint: string
  readonly id: FinanceDetailId
  readonly disabled: boolean
  readonly children: ReactNode
  readonly onDetails: (id: FinanceDetailId) => void
  readonly wide?: boolean
}) {
  const showDetails = useCallback(() => { onDetails(id) }, [onDetails, id])
  return <section className={css.card} data-wide={wide === true}>
    <header title={hint}><h2>{title}</h2><Button size="sm" variant="toolbar" disabled={disabled}
      aria-label={`查看${title}明细`} title="查看明细" icon={<IconChevronRightOutlineRegular size={14} />}
      onClick={showDetails} /></header>{children}
  </section>
}
function Trend({ item, title, hint, onDetails, wide = false }: {
  readonly item: FinanceSeries
  readonly title: string
  readonly hint: string
  readonly wide?: boolean
  readonly onDetails: (id: FinanceDetailId) => void
}) {
  const data = { labels: [...item.labels], series: item.series.map(row => ({ name: row.name, values: [...row.values] })) }
  const spec: ChartSpec | undefined = item.state === 'ready' && item.series.length > 0
    ? item.id === 'paymentTrend' ? { kind: 'bar', title, unit: '元', stacked: false, compact: true, data }
      : { kind: 'combo', title, unit: '元', compact: true, lineSeries: data.series.map(row => row.name), data } : undefined
  return <Panel title={title} hint={hint} id={item.id} disabled={item.state !== 'ready'} onDetails={onDetails} wide={wide}>
    {spec ? <div className={css.chart}><ChartView spec={spec} /></div>
      : <div className={css.state}>{stateText[item.state]}</div>}
  </Panel>
}
function Donut({ id, title, hint, state, groups, onDetails }: {
  readonly id: FinanceDetailId
  readonly title: string
  readonly hint: string
  readonly state: FinanceState
  readonly groups: readonly FinanceBucket[]
  readonly onDetails: (id: FinanceDetailId) => void
}) {
  const spec: ChartSpec | undefined = state === 'ready' && groups.length > 0
    ? { kind: 'donut', title, unit: '单', items: groups.map(group => ({ name: label(group.key), value: group.count })) }
    : undefined
  return <Panel title={title} hint={hint} id={id} disabled={state !== 'ready'} onDetails={onDetails}>
    {spec ? <div className={css.chart}><ChartView spec={spec} /></div>
      : <div className={css.state}>{stateText[state]}</div>}
  </Panel>
}
function Distribution({ id, title, hint, state, groups, onDetails }: {
  readonly id: FinanceDetailId
  readonly title: string
  readonly hint: string
  readonly state: FinanceState
  readonly groups: readonly FinanceBucket[]
  readonly onDetails: (id: FinanceDetailId) => void
}) {
  const total = groups.reduce((sum, group) => sum + group.count, 0)
  return <Panel title={title} hint={hint} id={id} disabled={state !== 'ready'} onDetails={onDetails}>
    {state !== 'ready' || !groups.length ? <div className={css.state}>{stateText[state]}</div>
      : <div className={css.distribution}>{groups.map(group => <div className={css.bucket} key={group.key}>
        <span title={label(group.key)}>{label(group.key)}</span><div className={css.track}>
          <div style={{ width: `${total ? group.count / total * 100 : 0}%` }} /></div>
        <strong>{id === 'requestTypes' ? financeMoney(group.amount) : group.count}</strong>
        <small>{total ? Math.round(group.count / total * 100) : 0}%</small>
      </div>)}</div>}
  </Panel>
}

/** 看板版式：上方五块财务结构，下方类型分布与待办；现有项目视角保留。 */
export function FinanceDashboardPanels({ board, onDetails }: {
  readonly board: FinanceBoard
  readonly onDetails: (id: FinanceDetailId) => void
}) {
  const contract = board.charts.find(item => item.id === 'contractTrend')
  const payment = board.charts.find(item => item.id === 'paymentTrend')
  const contractState = board.metrics.find(item => item.id === 'contracts')?.state ?? 'loading'
  const requestState = board.metrics.find(item => item.id === 'requests')?.state ?? 'loading'
  const invoiceState = board.metrics.find(item => item.id === 'invoices')?.state ?? 'loading'
  return <><div className={css.heroGrid}>
    {contract && <Trend item={contract} title="期间合同金额（元）" hint="按合同创建月份汇总合同金额" onDetails={onDetails} wide />}
    <Donut id="contractStatuses" title="合同执行状态" hint="按合同当前状态统计" state={contractState}
      groups={board.contractStatuses} onDetails={onDetails} />
    <Donut id="requestStatuses" title="付款申请状态" hint="按申请当前状态统计" state={requestState}
      groups={board.requestStatuses} onDetails={onDetails} />
    <Donut id="invoiceStatuses" title="发票付款状态" hint="按发票付款状态统计；不代表实际收款" state={invoiceState}
      groups={board.invoiceStatuses} onDetails={onDetails} />
  </div>{payment && <div className={css.paymentRow}><Trend item={payment} title="期间已付申请金额（元）"
    hint="按实际付款时间归集已付清申请的累计已付金额" onDetails={onDetails} /></div>}
  <div className={css.lowerGrid}><div className={css.distributions}>
    <Distribution id="contractTypes" title="合同类型分布" hint="按合同类型统计份数" state={contractState}
      groups={board.contractTypes} onDetails={onDetails} />
    <Distribution id="requestTypes" title="付款申请类型分布" hint="按申请类型统计单数与申请金额" state={requestState}
      groups={board.requestTypes} onDetails={onDetails} />
  </div><section className={css.card}><header><h2>需要关注</h2></header><p>按当前业务记录自动统计</p>
    <div className={css.attention}>{board.attention.map(item => <div key={item.id} className={css.attentionRow}>
      <span>{item.id === 'pendingRequests' ? '待审批付款申请' : '成本超预算项目'}</span>
      <strong>{item.state !== 'ready' || item.value === undefined ? '— — —' : item.unit === 'yuan'
        ? `${financeMoney(item.value)} 元` : `${item.value} 项`}</strong>
      {item.state !== 'ready' && <small>{stateText[item.state]}</small>}
    </div>)}</div>
  </section></div></>
}
