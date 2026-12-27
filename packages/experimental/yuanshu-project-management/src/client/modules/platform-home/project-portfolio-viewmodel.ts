/** 项目组合总览视图模型：把项目卡与聚合指标映射为首页卡片数据；缺失字段保持 undefined，由展示层占位。 */
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { ProjectHome, ProjectHomeMetrics } from './project-home-model.ts'
import type { DataStatus } from './project-workbench-model.ts'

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
  readonly attention: readonly PortfolioAttention[]
  readonly finance: readonly PortfolioFinanceItem[]
}

const SOURCE = '项目卡与工作台聚合'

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
  const metrics = home.metrics
  const highRisk = finiteNumber(metrics?.riskHigh)
  const overdue = finiteNumber(metrics?.overdueMilestones)
  return {
    metrics: [
      { key: 'total', label: '项目总数', value: countText(metrics?.total, '个'), hint: '当前授权项目卡数量', tone: 'accent', status: 'ready', source: SOURCE },
      { key: 'active', label: '进行中项目', value: countText(metrics?.active, '个'), hint: '状态为进行中的项目', tone: 'success', status: 'ready', source: SOURCE },
      { key: 'riskHigh', label: '高风险项目', value: countText(highRisk, '个'), hint: '风险等级为高的项目', tone: (highRisk ?? 0) > 0 ? 'danger' : 'neutral', status: 'ready', source: SOURCE },
      { key: 'avgProgress', label: '平均进度', value: percentText(metrics?.avgProgress), hint: '当前项目卡平均进度', tone: 'accent', status: 'ready', source: SOURCE },
      { key: 'milestones', label: '里程碑完成', value: milestoneText(metrics), hint: '已完成 / 全部里程碑', tone: 'neutral', status: 'ready', source: SOURCE },
      { key: 'overdueMilestones', label: '逾期里程碑', value: countText(overdue, '项'), hint: '计划日期已过且未完成', tone: (overdue ?? 0) > 0 ? 'warn' : 'neutral', status: 'ready', source: SOURCE },
    ],
    projects: (home.projects ?? []).map(projectView),
    projectsAvailable: home.projects !== undefined,
    attention: [
      { key: 'riskHigh', label: '高风险项目', value: countText(highRisk, '个'), hint: '优先核查交付与资源风险', tone: 'danger', status: 'ready', source: SOURCE },
      { key: 'riskMedium', label: '中风险项目', value: countText(metrics?.riskMedium, '个'), hint: '持续跟踪风险变化', tone: 'warn', status: 'ready', source: SOURCE },
      { key: 'overdueMilestones', label: '逾期里程碑', value: countText(overdue, '项'), hint: '计划日期已过且未完成的里程碑', tone: 'warn', status: 'ready', source: SOURCE },
      { key: 'overdueProjects', label: '涉及逾期项目', value: countText(metrics?.overdueProjects, '个'), hint: '存在逾期里程碑的项目数', tone: 'warn', status: 'ready', source: SOURCE },
      { key: 'nextNode', label: '最近未完成节点', value: nextMilestoneText(metrics), hint: '按计划日期最早的未完成里程碑', tone: 'accent', status: 'ready', source: SOURCE },
      { key: 'health', label: '项目健康度 / 毛利', value: undefined, hint: '跨项目健康度与毛利需财务与项目联合口径，暂不推算', tone: 'neutral', status: 'not-connected', source: '需财务与项目联合口径' },
    ],
    finance: [
      { key: 'contractTotal', label: '合同总额', value: amountText(metrics?.contractTotal), status: 'ready', source: SOURCE },
      { key: 'budgetTotal', label: '预算总额', value: amountText(metrics?.budgetTotal), status: 'ready', source: SOURCE },
      { key: 'actualTotal', label: '实际成本', value: amountText(metrics?.actualTotal), status: 'ready', source: SOURCE },
      { key: 'laborHours', label: '累计工时', value: countText(metrics?.laborHours, '小时'), status: 'ready', source: SOURCE },
      { key: 'laborCost', label: '工时成本', value: amountText(metrics?.laborCost), status: 'ready', source: SOURCE },
    ],
  }
}
