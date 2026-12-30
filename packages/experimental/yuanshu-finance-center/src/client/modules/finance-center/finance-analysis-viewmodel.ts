/** 财务分析投影：复用财务看板指标与图表，公司级指标暂未提供时显示占位与说明。 */
import type { FinanceAnalysisAttention, FinanceAnalysisBoard, FinanceAnalysisChart, FinanceAnalysisDistribution,
  FinanceAnalysisGrade, FinanceAnalysisMetric } from './finance-analysis-model.ts'
import { projectBudgetState, STATE_TEXT } from './finance-queue-helpers.ts'
import type { FinanceBucket, FinanceBoard, FinanceDetailId, FinanceMetric, FinanceSeries, FinanceState } from './model.ts'
import { financeLabel, financeMoney } from './presentation.ts'

interface MetricMeta {
  readonly label: string
  readonly source: string
  readonly recordsUnit?: string
}

const METRIC_META: Readonly<Record<FinanceMetric['id'], MetricMeta>> = {
  contractAmount: { label: '合同金额', source: '合同台账' },
  budget: { label: '项目预算总额', source: '项目预算与成本' },
  cost: { label: '项目累计成本', source: '项目预算与成本' },
  contracts: { label: '合同份数', source: '合同台账', recordsUnit: '份' },
  invoices: { label: '发票单数', source: '发票台账', recordsUnit: '张' },
  requests: { label: '付款申请单数', source: '付款申请台账', recordsUnit: '笔' },
  revenue: { label: '公司营业收入', source: '公司级财务汇总（暂未提供）' },
  cash: { label: '公司现金流', source: '公司级财务汇总（暂未提供）' },
  profit: { label: '公司利润', source: '公司级财务汇总（暂未提供）' },
}

const C_METRICS: readonly FinanceAnalysisMetric[] = [
  { id: 'receivableAging', label: '应收账款账龄', value: '— — —', grade: 'C', state: 'unsupported',
    stateLabel: '暂未提供', sourceLabel: '公司级财务汇总（暂未提供）', hint: '后台暂未提供应收账龄统计，不由单据金额推算' },
  { id: 'collectionRate', label: '回款率', value: '— — —', grade: 'C', state: 'unsupported',
    stateLabel: '暂未提供', sourceLabel: '公司级财务汇总（暂未提供）', hint: '后台暂未提供回款率统计，不由单据金额推算' },
]

interface ChartMeta {
  readonly title: string
  readonly hint: string
  readonly source: string
  readonly kind: 'combo' | 'bar'
  readonly unit: string
}

const CHART_META: Readonly<Record<FinanceSeries['id'], ChartMeta>> = {
  contractTrend: { title: '合同金额趋势', hint: '按合同创建月份汇总合同金额', source: '合同台账', kind: 'combo', unit: '元' },
  paymentTrend: { title: '已付申请金额趋势', hint: '按实际付款时间归集已付清申请的累计已付金额',
    source: '付款申请台账', kind: 'bar', unit: '元' },
  invoiceTrend: { title: '月度发票单数', hint: '按发票日期统计单数，不代表实际收款', source: '发票台账', kind: 'combo', unit: '单' },
  projectComparison: { title: '项目预算与成本', hint: '按预算排序展示前十个项目；差额＝预算－成本，单位：元',
    source: '项目预算与成本', kind: 'combo', unit: '元' },
}

function stateLabel(grade: FinanceAnalysisGrade, state: FinanceState): string {
  return grade === 'C' ? '暂未提供' : STATE_TEXT[state]
}

function metricState(board: FinanceBoard, id: FinanceMetric['id']): FinanceState {
  return board.metrics.find(item => item.id === id)?.state ?? 'loading'
}

function metricView(metric: FinanceMetric): FinanceAnalysisMetric {
  const meta = METRIC_META[metric.id]
  const grade: FinanceAnalysisGrade = metric.state === 'unsupported' ? 'C' : 'A'
  const ready = metric.state === 'ready' && metric.value !== undefined
  const value = metric.state !== 'ready' || metric.value === undefined ? '— — —'
    : metric.unit === 'yuan' ? financeMoney(metric.value) : metric.value.toLocaleString('zh-CN')
  const unit = ready ? (metric.unit === 'yuan' ? '元' : meta.recordsUnit) : undefined
  return {
    id: metric.id,
    label: meta.label,
    value,
    ...(unit === undefined ? {} : { unit }),
    grade,
    state: metric.state,
    stateLabel: stateLabel(grade, metric.state),
    sourceLabel: meta.source,
    ...(grade === 'C' ? {} : { detailId: metric.id }),
    ...(grade === 'C' ? { hint: '后台暂未提供公司级统计，不由单据金额推算' } : {}),
  }
}

function chartView(series: FinanceSeries): FinanceAnalysisChart {
  const meta = CHART_META[series.id]
  return {
    id: series.id,
    title: meta.title,
    hint: meta.hint,
    state: series.state,
    stateLabel: stateLabel('A', series.state),
    sourceLabel: meta.source,
    kind: meta.kind,
    unit: meta.unit,
    labels: series.labels,
    series: series.series.map(item => ({ name: item.name, values: item.values })),
    detailId: series.id,
  }
}

function distributionView(id: FinanceDetailId, title: string, hint: string, source: string, unit: string,
  state: FinanceState, buckets: readonly FinanceBucket[],
  dictionary?: Readonly<Record<string, string>>): FinanceAnalysisDistribution {
  return {
    id,
    title,
    hint,
    state,
    stateLabel: stateLabel('A', state),
    sourceLabel: source,
    unit,
    groups: state === 'ready'
      ? buckets.map(bucket => ({ key: bucket.key, label: financeLabel(bucket.key, dictionary), count: bucket.count }))
      : [],
  }
}

function countText(value: number | bigint | undefined, state: FinanceState, unit: string): string {
  return state === 'ready' && value !== undefined ? `${value.toLocaleString('zh-CN')} ${unit}` : '— — —'
}

function attentionView(board: FinanceBoard): readonly FinanceAnalysisAttention[] {
  const pending = board.attention.find(item => item.id === 'pendingRequests')
  const overBudget = board.attention.find(item => item.id === 'overBudget')
  const projectReady = board.projectReadState === 'ready'
  const incomplete = projectReady
    ? board.projects.filter(row => projectBudgetState(row) === 'incomplete').length
    : undefined
  const pendingState = pending?.state ?? 'loading'
  const overState = overBudget?.state ?? 'loading'
  return [
    { id: 'pendingRequests', label: '待审批付款申请', value: countText(pending?.value, pendingState, '笔'),
      grade: 'A', state: pendingState, stateLabel: stateLabel('A', pendingState), sourceLabel: '付款申请台账',
      hint: '当前可见付款申请中状态为待审批的数量', drill: 'pending-payments' },
    { id: 'overBudget', label: '成本超预算项目', value: countText(overBudget?.value, overState, '个'),
      grade: 'A', state: overState, stateLabel: stateLabel('A', overState), sourceLabel: '项目预算与成本',
      hint: '仅统计预算和累计成本均存在的项目', drill: 'over-budget' },
    { id: 'incompleteProjects', label: '预算或成本不完整项目', value: countText(incomplete, board.projectReadState, '个'),
      grade: 'A', state: board.projectReadState, stateLabel: stateLabel('A', board.projectReadState),
      sourceLabel: '项目预算与成本',
      hint: '缺少预算或累计成本的项目不计算执行率', drill: 'incomplete-projects' },
    { id: 'aging', label: '应收账龄 / 回款率', value: '— — —', grade: 'C', state: 'unsupported', stateLabel: '暂未提供',
      sourceLabel: '公司级财务汇总（暂未提供）', hint: '后台暂未提供正式统计，不根据单据金额推算' },
  ]
}

/**
 * 从财务看板生成财务分析指标、图表、分布与关注项。
 * @param board - 已由财务中心计算的财务看板。
 * @returns 财务分析页展示模型，未接入或缺失项保留占位与来源。
 */
export function financeAnalysisView(board: FinanceBoard): FinanceAnalysisBoard {
  const contractState = metricState(board, 'contracts')
  const invoiceState = metricState(board, 'invoices')
  const requestState = metricState(board, 'requests')
  return {
    metrics: [...board.metrics.map(metricView), ...C_METRICS],
    charts: board.charts.map(chartView),
    distributions: [
      distributionView('contractStatuses', '合同执行状态', '按合同当前状态统计份数', '合同台账', '份',
        contractState, board.contractStatuses, board.dictionaries?.shaoshi_canonical_status),
      distributionView('contractTypes', '合同类型分布', '按合同类型统计份数', '合同台账', '份',
        contractState, board.contractTypes, board.dictionaries?.ss_init_admin_11_main_contract_type),
      distributionView('requestStatuses', '付款申请状态', '按申请当前状态统计单数', '付款申请台账', '笔',
        requestState, board.requestStatuses, board.dictionaries?.ss_payment_request_status),
      distributionView('requestTypes', '付款申请类型分布', '按申请类型统计单数', '付款申请台账', '笔',
        requestState, board.requestTypes, board.dictionaries?.ss_payment_type),
      distributionView('invoiceStatuses', '发票付款状态', '按发票付款状态统计张数，不代表实际收款', '发票台账', '张',
        invoiceState, board.invoiceStatuses, board.dictionaries?.shaoshi_payment_status_2),
    ],
    attention: attentionView(board),
    note: '统计说明：应发工资不等于实发；待付款不推断为已到期应付款；公司级营收、利润、现金流、应收账龄与回款率暂未提供，不填零也不由单据金额推算。',
  }
}
