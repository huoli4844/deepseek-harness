/** 项目组合总览视图模型：把项目卡与聚合指标映射为首页卡片数据；缺失字段保持 undefined，由展示层占位。 */
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { ProjectHome, ProjectHomeMetrics } from './project-home-model.ts'
import type { DataStatus } from './project-workbench-model.ts'
import { effectiveProjectMetrics } from './project-metrics.ts'
import { prioritizeProjects } from './project-navigation.ts'

/** 项目组合总览首页最多展示的项目卡数量；超出部分通过项目总览查看。 */
export const PORTFOLIO_PROJECT_LIMIT = 6

/** 总览卡片色调，仅用于语义提示，不承载业务档位判定。 */
export type PortfolioTone = 'accent' | 'neutral' | 'success' | 'warn' | 'danger'

/** 总览顶部指标卡。 */
export interface PortfolioMetric {
  readonly key: string
  readonly label: string
  readonly value?: string | undefined
  readonly hint?: string | undefined
  readonly tone: PortfolioTone
  readonly status: DataStatus
  readonly source: string
}

/** 总览项目进度卡。 */
export interface PortfolioProject {
  readonly code: string
  readonly name: string
  readonly stage: string
  readonly status: string
  readonly riskLevel?: string | undefined
  readonly progressPercent?: number | undefined
  readonly overdueMilestones?: number | undefined
  readonly nextMilestone?: string | undefined
  readonly tone: PortfolioTone
}

/** 总览关注事项行。 */
export interface PortfolioAttention {
  readonly key: string
  readonly label: string
  readonly value?: string | undefined
  readonly hint?: string | undefined
  readonly tone: PortfolioTone
  readonly status: DataStatus
  readonly source: string
}

/** 总览资金与成本摘要项。 */
export interface PortfolioFinanceItem {
  readonly key: string
  readonly label: string
  readonly value?: string | undefined
  readonly status: DataStatus
  readonly source: string
}

/** 项目组合总览完整展示模型。 */
export interface ProjectPortfolioView {
  readonly metrics: readonly PortfolioMetric[]
  readonly projects: readonly PortfolioProject[]
  readonly projectsAvailable: boolean
  readonly projectTotal: number
  readonly hiddenProjectCount: number
  readonly attention: readonly PortfolioAttention[]
  readonly finance: readonly PortfolioFinanceItem[]
}

const SOURCE = '项目卡与项目统计'

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function countText(value: unknown, unit: string): string | undefined {
  const number = finiteNumber(value)
  return number === undefined ? undefined : `${number.toLocaleString('zh-CN')} ${unit}`
}

function amountText(value: unknown): string | undefined {
  const number = finiteNumber(value)
  return number === undefined ? undefined : `¥${number.toLocaleString('zh-CN')}`
}

function percentText(value: unknown): string | undefined {
  const number = finiteNumber(value)
  return number === undefined ? undefined : `${number}%`
}

function milestoneText(metrics: ProjectHomeMetrics | undefined): string | undefined {
  const done = finiteNumber(metrics?.milestoneDone)
  const total = finiteNumber(metrics?.milestoneTotal)
  return done === undefined || total === undefined
    ? undefined
    : `${done.toLocaleString('zh-CN')} / ${total.toLocaleString('zh-CN')} 项`
}

function nextMilestoneText(metrics: ProjectHomeMetrics | undefined): string | undefined {
  const next = metrics?.nextNode
  return next === undefined ? undefined : `${next.project} · ${next.name} · ${next.planDate}`
}

function projectTone(card: ProjectCardData): PortfolioTone {
  if (card.riskLevel === 'high') return 'danger'
  if ((card.overdueMilestones ?? 0) > 0) return 'warn'
  if (card.status === 'completed') return 'success'
  return 'neutral'
}

function projectView(card: ProjectCardData): PortfolioProject {
  const next = card.nextMilestone
  const nextText = next === undefined
    ? undefined
    : next.planDate === undefined ? next.name : `${next.name} · ${next.planDate}`
  return {
    code: card.code,
    name: card.name,
    stage: card.stage,
    status: card.status,
    riskLevel: card.riskLevel,
    progressPercent: card.progressPercent,
    overdueMilestones: card.overdueMilestones,
    nextMilestone: nextText,
    tone: projectTone(card),
  }
}

/**
 * 构造项目组合总览展示模型。
 * @param home - 工作台首页投影。
 * @returns 总览指标、项目进度卡、关注事项与资金摘要。
 */
export function projectPortfolioView(home: ProjectHome): ProjectPortfolioView {
  const metrics = effectiveProjectMetrics(home.metrics, home.projects)
  const highRisk = finiteNumber(metrics?.riskHigh)
  const overdue = finiteNumber(metrics?.overdueMilestones)
  const total = countText(metrics?.total, '个')
  const active = countText(metrics?.active, '个')
  const riskHigh = countText(highRisk, '个')
  const avgProgress = percentText(metrics?.avgProgress)
  const milestones = milestoneText(metrics)
  const overdueMilestones = countText(overdue, '项')
  const riskMedium = countText(metrics?.riskMedium, '个')
  const overdueProjects = countText(metrics?.overdueProjects, '个')
  const nextNode = nextMilestoneText(metrics)
  const contractTotal = amountText(metrics?.contractTotal)
  const budgetTotal = amountText(metrics?.budgetTotal)
  const actualTotal = amountText(metrics?.actualTotal)
  const laborHours = countText(metrics?.laborHours, '小时')
  const laborCost = amountText(metrics?.laborCost)
  const ready = (value: string | undefined): DataStatus => value === undefined ? 'pending' : 'ready'
  const ordered = prioritizeProjects(home.projects ?? [])
  const visible = ordered.slice(0, PORTFOLIO_PROJECT_LIMIT)
  return {
    metrics: [
      { key: 'total', label: '项目总数', value: total, hint: '当前授权项目卡数量', tone: 'accent', status: ready(total), source: SOURCE },
      { key: 'active', label: '进行中项目', value: active, hint: '状态为进行中的项目', tone: 'success', status: ready(active), source: SOURCE },
      { key: 'riskHigh', label: '高风险项目', value: riskHigh, hint: '风险等级为高的项目', tone: (highRisk ?? 0) > 0 ? 'danger' : 'neutral', status: ready(riskHigh), source: SOURCE },
      { key: 'avgProgress', label: '平均进度', value: avgProgress, hint: '当前项目卡平均进度', tone: 'accent', status: ready(avgProgress), source: SOURCE },
      { key: 'milestones', label: '里程碑完成', value: milestones, hint: '已完成 / 全部里程碑', tone: 'neutral', status: ready(milestones), source: SOURCE },
      { key: 'overdueMilestones', label: '逾期里程碑', value: overdueMilestones, hint: '计划日期已过且未完成', tone: (overdue ?? 0) > 0 ? 'warn' : 'neutral', status: ready(overdueMilestones), source: SOURCE },
    ],
    projects: visible.map(projectView),
    projectsAvailable: home.projects !== undefined,
    projectTotal: ordered.length,
    hiddenProjectCount: Math.max(0, ordered.length - visible.length),
    attention: [
      { key: 'riskHigh', label: '高风险项目', value: riskHigh, hint: '优先核查交付与资源风险', tone: 'danger', status: ready(riskHigh), source: SOURCE },
      { key: 'riskMedium', label: '中风险项目', value: riskMedium, hint: '持续跟踪风险变化', tone: 'warn', status: ready(riskMedium), source: SOURCE },
      { key: 'overdueMilestones', label: '逾期里程碑', value: overdueMilestones, hint: '计划日期已过且未完成的里程碑', tone: 'warn', status: ready(overdueMilestones), source: SOURCE },
      { key: 'overdueProjects', label: '涉及逾期项目', value: overdueProjects, hint: '存在逾期里程碑的项目数', tone: 'warn', status: ready(overdueProjects), source: SOURCE },
      { key: 'nextNode', label: '最近未完成节点', value: nextNode, hint: '按计划日期最早的未完成里程碑', tone: 'accent', status: ready(nextNode), source: SOURCE },
      { key: 'health', label: '项目健康度 / 毛利', value: undefined, hint: '跨项目健康度与毛利需财务与项目联合统计，当前暂不展示', tone: 'neutral', status: 'not-connected', source: '财务与项目联合统计' },
    ],
    finance: [
      { key: 'contractTotal', label: '合同总额', value: contractTotal, status: ready(contractTotal), source: SOURCE },
      { key: 'budgetTotal', label: '预算总额', value: budgetTotal, status: ready(budgetTotal), source: SOURCE },
      { key: 'actualTotal', label: '实际成本', value: actualTotal, status: ready(actualTotal), source: SOURCE },
      { key: 'laborHours', label: '累计工时', value: laborHours, status: ready(laborHours), source: SOURCE },
      { key: 'laborCost', label: '工时成本', value: laborCost, status: ready(laborCost), source: SOURCE },
    ],
  }
}
