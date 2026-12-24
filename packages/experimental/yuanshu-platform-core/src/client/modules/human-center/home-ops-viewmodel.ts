/** 人力运营总览视图模型：把生命周期概览与单据统计整理成 KPI、图表、用工关注与资源入口。 */
import type { ChartSpec } from '../../charts/model.ts'
import type { HumanDecisionBoard } from './decision-model.ts'
import type { HumanBoard, HumanRecordItem } from './model.ts'
import { HR_RECORD_SHORTCUTS } from './hr-resource-model.ts'
import type { HrTabId } from './hr-resource-model.ts'
import { humanPublicFocuses } from './home-viewmodel.ts'
import type { HumanPublicFocus } from './home-viewmodel.ts'

/** 顶部关键指标卡的语义色调。 */
export type HumanOpsKpiTone = 'primary' | 'info' | 'success' | 'warn'

/** 顶部关键指标卡模型。 */
export interface HumanOpsKpi {
  readonly id: string
  readonly label: string
  readonly value: string | undefined
  readonly detail: string
  /** 概览缺数时的统一下钻占位说明。 */
  readonly missingNote: string
  readonly tone: HumanOpsKpiTone
  readonly tab: HrTabId
  readonly resource: string | undefined
  /** 直接打开业务域内的办理视图；缺省时按 resource 打开单据台账。 */
  readonly view?: string
  /** 办理视图的初始状态筛选。 */
  readonly status?: string
}

interface KpiDefinition {
  readonly id: string
  readonly label: string
  readonly detail: string
  readonly tone: HumanOpsKpiTone
  readonly tab: HrTabId
  readonly resource?: string
  readonly view?: string
  readonly status?: string
}

const KPI_DEFINITIONS: readonly KpiDefinition[] = [
  { id: 'headcount', label: '全部在职', detail: '试用期、正式在职、变动中与离职办理中合计', tone: 'primary', tab: 'employee', view: 'view:employee-profile', status: '__active__' },
  { id: 'pending-onboard', label: '待入职', detail: '已录用待办理入职', tone: 'info', tab: 'employee', view: 'view:employee-profile', status: 'PENDING_ONBOARD' },
  { id: 'probation', label: '试用期', detail: '当前处于试用期阶段的员工', tone: 'info', tab: 'employee', view: 'view:employee-profile', status: 'PROBATION' },
  { id: 'regular', label: '正式在职', detail: '已完成转正的正式员工', tone: 'success', tab: 'employee', view: 'view:employee-profile', status: 'REGULAR' },
  { id: 'changing', label: '变动中', detail: '调岗或人员异动办理中', tone: 'warn', tab: 'employee', resource: 'employee-changes' },
  { id: 'resigning', label: '离职办理中', detail: '已发起离职尚未办结', tone: 'warn', tab: 'exit', view: 'view:exit-employees', status: 'resigning' },
  { id: 'departures-month', label: '本月离职', detail: '本月生命周期口径离职人数', tone: 'warn', tab: 'exit', view: 'view:exit-employees', status: 'terminated' },
  { id: 'changes-month', label: '本月异动', detail: '本月生命周期口径人员异动', tone: 'info', tab: 'employee', resource: 'employee-changes' },
]

const ATTENTION_LABELS = new Set(['试用期评估逾期', '合同 60 天内到期', '本月待转正'])

/** 图表展示模型；数据不足时 spec 为空，由组件显示对应的空态说明。 */
export interface HumanOpsChart {
  readonly id: string
  readonly title: string
  readonly note: string
  readonly spec: ChartSpec | undefined
  readonly empty: string
}

/** 资源入口展示模型，包含真实单据总数或权限/加载状态。 */
export interface HumanOpsShortcut {
  readonly id: string
  readonly label: string
  readonly tab: HrTabId
  readonly resource: string
  readonly count: string
  readonly state: 'loading' | 'ready' | 'denied' | 'failure'
}

function cardValue(board: HumanBoard, label: string): string | undefined {
  return board.cards.find(card => card.label === label)?.value
}

/**
 * 构造顶部八项人员与用工关键指标。
 * @param board - 由生命周期概览生成的看板模型。
 * @returns 每项指标保留原始值，缺失时由展示层按占位规则处理。
 */
export function humanOpsKpis(board: HumanBoard): readonly HumanOpsKpi[] {
  return KPI_DEFINITIONS.map(definition => ({
    id: definition.id,
    label: definition.label,
    value: cardValue(board, definition.label),
    detail: definition.detail,
    missingNote: '接口就绪 · 待抓样 · 来源：员工生命周期概览',
    tone: definition.tone,
    tab: definition.tab,
    resource: definition.resource,
    ...(definition.view === undefined ? {} : { view: definition.view }),
    ...(definition.status === undefined ? {} : { status: definition.status }),
  }))
}

function probationLossFocus(board: HumanBoard): HumanPublicFocus {
  const raw = cardValue(board, '试用期流失率')
  const numeric = raw === undefined ? undefined : Number.parseFloat(raw)
  return {
    key: 'probation-loss',
    label: '试用期流失率',
    value: raw ?? '— — —',
    pending: raw === undefined,
    note: '试用期内离职人数占近期入职人数的比例',
    tone: numeric !== undefined && numeric > 0 ? 'warn' : 'neutral',
    tab: 'employee',
    resource: 'probation-reviews',
  }
}

/**
 * 构造不与顶部指标重复的用工关注项，并补充试用期流失率。
 * @param board - 由生命周期概览生成的看板模型。
 * @returns 用工关注项；缺失值保持 pending 由展示层标注。
 */
export function humanOpsFocuses(board: HumanBoard): readonly HumanPublicFocus[] {
  const focuses = humanPublicFocuses(board).filter(focus => ATTENTION_LABELS.has(focus.label))
  return [...focuses, probationLossFocus(board)]
}

function workforceSpec(board: HumanBoard): ChartSpec | undefined {
  const points = board.workforce
  if (points === undefined) return undefined
  const items = points.filter(point => point.count > 0).map(point => ({ name: point.label, value: point.count }))
  if (items.length === 0) return undefined
  return { kind: 'donut', title: '在职人员结构', unit: '人', items }
}

function tenureSpec(board: HumanBoard): ChartSpec | undefined {
  const points = board.tenure
  if (points === undefined || points.every(point => point.count === 0)) return undefined
  return {
    kind: 'bar',
    title: '司龄分布',
    unit: '人',
    stacked: false,
    data: {
      labels: points.map(point => point.label),
      series: [{ name: '人数', values: points.map(point => point.count) }],
    },
  }
}

function changeTrendSpec(board: HumanBoard): ChartSpec | undefined {
  const points = board.eventTrend
  if (points === undefined || points.length === 0) return undefined
  return {
    kind: 'line',
    title: '近期人员变更趋势',
    unit: '人',
    data: {
      labels: points.map(point => point.date.slice(5)),
      series: [{ name: '变更人数', values: points.map(point => point.count) }],
    },
  }
}

function recordSpec(records: readonly HumanRecordItem[] | undefined): ChartSpec | undefined {
  if (records === undefined || records.length === 0) return undefined
  const totals: number[] = []
  for (const item of records) {
    if (item.state !== 'ready' || item.total === undefined) return undefined
    totals.push(item.total)
  }
  return {
    kind: 'bar',
    title: '人力业务单据分布',
    unit: '条',
    stacked: false,
    data: {
      labels: records.map(item => item.label),
      series: [{ name: '记录数', values: totals }],
    },
  }
}

/**
 * 构造人力运营总览的四张真实数据图表。
 * @param board - 由生命周期概览生成的看板模型。
 * @param records - 人力单据分页总数；缺失或未全部就绪时不绘制单据图表。
 * @returns 在职结构、司龄分布、变更趋势与单据分布图表。
 */
export function humanOpsCharts(board: HumanBoard, records?: readonly HumanRecordItem[]): readonly HumanOpsChart[] {
  return [
    { id: 'workforce', title: '在职人员结构', note: '按员工生命周期状态', spec: workforceSpec(board),
      empty: '暂无可展示的员工状态数据' },
    { id: 'tenure', title: '司龄分布', note: '按入职日期口径', spec: tenureSpec(board),
      empty: '暂无可展示的司龄分布' },
    { id: 'change-trend', title: '近期人员变更趋势', note: '按生命周期最近变更日期统计人数', spec: changeTrendSpec(board),
      empty: '暂无可展示的人员变更趋势' },
    { id: 'records', title: '人力业务单据分布', note: '各资源分页记录总数，全部就绪时展示', spec: recordSpec(records),
      empty: '人力资源单据暂未全部就绪，暂不绘图' },
  ]
}

/** 跨业务域关注项：来自人力决策问题清单中项目工时与工资核算两类。 */
export interface HumanCrossDomainIssue {
  readonly key: string
  readonly title: string
  readonly fact: string
  readonly action: string
  readonly tone: 'warn' | 'neutral'
}

const CROSS_DOMAIN_ISSUE_KEYS = new Set(['labor', 'payroll'])

/**
 * 从人力决策问题清单提取跨业务域关注项，排除生命周期阶段已展示的重复项。
 * @param decision - 人力决策看板；尚未读取时为 undefined。
 * @returns 项目工时证据与工资核算两类关注项。
 */
export function humanCrossDomainIssues(decision: HumanDecisionBoard | undefined): readonly HumanCrossDomainIssue[] {
  if (decision === undefined) return []
  return decision.issues.filter(issue => CROSS_DOMAIN_ISSUE_KEYS.has(issue.key)).map(issue => ({
    key: issue.key,
    title: issue.title,
    fact: issue.fact,
    action: issue.action,
    tone: issue.tone,
  }))
}

/**
 * 为八个资源入口映射真实记录总数与读取状态。
 * @param records - 人力单据分页总数。
 * @returns 保留资源顺序与读取状态的入口模型。
 */
export function humanOpsShortcuts(records?: readonly HumanRecordItem[]): readonly HumanOpsShortcut[] {
  return HR_RECORD_SHORTCUTS.map((shortcut) => {
    const record = records?.find(item => item.label === shortcut.label)
    const state = record?.state ?? 'loading'
    let count = '正在读取…'
    if (state === 'denied') count = '权限受限'
    else if (state === 'failure') count = '读取失败'
    else if (state === 'ready') {
      count = record?.total === undefined ? '— — —' : `${record.total.toLocaleString('zh-CN')} 条`
    }
    return { id: shortcut.resource, label: shortcut.label, tab: shortcut.tab, resource: shortcut.resource, count, state }
  })
}
