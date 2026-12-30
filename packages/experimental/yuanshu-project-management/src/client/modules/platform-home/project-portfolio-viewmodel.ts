/** 项目驾驶舱视图模型：把项目卡与聚合指标映射为驾驶舱数据；缺失字段保持 undefined，由展示层占位。 */
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { ProjectHome, ProjectHomeMetrics } from './project-home-model.ts'
import type { DataStatus } from './project-workbench-model.ts'
import { effectiveProjectMetrics } from './project-metrics.ts'
import { prioritizeProjects } from './project-navigation.ts'

/** 项目驾驶舱首页最多展示的项目数量；超出部分通过项目总览查看。 */
export const PORTFOLIO_PROJECT_LIMIT = 6

/** 项目驾驶舱近期关键节点最多展示数量；超出部分通过项目总览里程碑查看。 */
export const PORTFOLIO_NODE_LIMIT = 6

/** 驾驶舱语义色调，仅用于状态提示，不承载业务档位判定。 */
export type PortfolioTone = 'accent' | 'neutral' | 'success' | 'warn' | 'danger'

/** 驾驶舱顶部指标卡。 */
export interface PortfolioMetric {
  readonly key: string
  readonly label: string
  readonly value?: string | undefined
  readonly hint?: string | undefined
  readonly tone: PortfolioTone
  readonly status: DataStatus
  readonly source: string
}

/** 驾驶舱项目推进行。 */
export interface PortfolioProject {
  readonly code: string
  readonly name: string
  readonly stage: string
  readonly status: string
  readonly managerName?: string | undefined
  readonly endDate?: string | undefined
  readonly riskLevel?: string | undefined
  readonly progressPercent?: number | undefined
  readonly overdueMilestones?: number | undefined
  readonly nextMilestoneName?: string | undefined
  readonly nextMilestoneDate?: string | undefined
  readonly tone: PortfolioTone
}

/** 驾驶舱近期关键节点，来自项目卡下一节点并按计划日期升序。 */
export interface PortfolioNode {
  readonly key: string
  readonly code: string
  readonly projectName: string
  readonly name: string
  readonly planDate?: string | undefined
  readonly tone: PortfolioTone
}

/** 项目驾驶舱完整展示模型。 */
export interface ProjectPortfolioView {
  readonly metrics: readonly PortfolioMetric[]
  readonly projects: readonly PortfolioProject[]
  readonly projectsAvailable: boolean
  readonly projectTotal: number
  readonly hiddenProjectCount: number
  readonly nodes: readonly PortfolioNode[]
  readonly nodeTotal: number
  readonly hiddenNodeCount: number
}

const SOURCE = '项目卡与项目统计'

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function countText(value: unknown, unit: string): string | undefined {
  const number = finiteNumber(value)
  return number === undefined ? undefined : `${number.toLocaleString('zh-CN')} ${unit}`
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

function projectTone(card: ProjectCardData): PortfolioTone {
  if (card.riskLevel === 'high') return 'danger'
  if ((card.overdueMilestones ?? 0) > 0) return 'warn'
  if (card.status === 'completed') return 'success'
  return 'neutral'
}

function projectView(card: ProjectCardData): PortfolioProject {
  const next = card.nextMilestone
  return {
    code: card.code,
    name: card.name,
    stage: card.stage,
    status: card.status,
    managerName: card.managerName,
    endDate: card.endDate,
    riskLevel: card.riskLevel,
    progressPercent: card.progressPercent,
    overdueMilestones: card.overdueMilestones,
    nextMilestoneName: next?.name,
    nextMilestoneDate: next?.planDate,
    tone: projectTone(card),
  }
}

function nodeViews(cards: readonly ProjectCardData[]): readonly PortfolioNode[] {
  return cards.flatMap((card) => {
    const next = card.nextMilestone
    if (next === undefined) return []
    return [{
      key: `${card.code}-${next.name}`,
      code: card.code,
      projectName: card.name,
      name: next.name,
      ...(next.planDate === undefined ? {} : { planDate: next.planDate }),
      tone: projectTone(card),
    }]
  }).sort((left, right) => {
    if (left.planDate === right.planDate) return 0
    if (left.planDate === undefined) return 1
    if (right.planDate === undefined) return -1
    return left.planDate.localeCompare(right.planDate)
  })
}

/**
 * 构造项目驾驶舱展示模型。
 * @param home - 工作台首页投影。
 * @returns 核心指标、推进项目与近期关键节点。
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
  const ready = (value: string | undefined): DataStatus => value === undefined ? 'pending' : 'ready'
  const ordered = prioritizeProjects(home.projects ?? [])
  const visible = ordered.slice(0, PORTFOLIO_PROJECT_LIMIT)
  const orderedNodes = nodeViews(ordered)
  const visibleNodes = orderedNodes.slice(0, PORTFOLIO_NODE_LIMIT)
  return {
    metrics: [
      { key: 'total', label: '在管项目', value: total, hint: '当前授权可见的项目数量', tone: 'accent', status: ready(total), source: SOURCE },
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
    nodes: visibleNodes,
    nodeTotal: orderedNodes.length,
    hiddenNodeCount: Math.max(0, orderedNodes.length - visibleNodes.length),
  }
}
