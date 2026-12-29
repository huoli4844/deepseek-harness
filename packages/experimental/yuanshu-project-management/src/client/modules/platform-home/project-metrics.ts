/** 项目工作台聚合指标补齐：宿主未返回汇总时，只从已加载项目卡做可核对的计数与完整求和。 */
import type { ProjectCardData } from './ProjectCardList.tsx'
import type { ProjectHomeMetrics } from './project-home-model.ts'

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function sumComplete(
  projects: readonly ProjectCardData[],
  pick: (project: ProjectCardData) => number | undefined,
): number | undefined {
  if (projects.length === 0) return undefined
  let total = 0
  for (const project of projects) {
    const value = finiteNumber(pick(project))
    if (value === undefined) return undefined
    total += value
  }
  return total
}

/**
 * 合并宿主聚合指标与项目卡可推导指标；已有统计优先，推导值只覆盖缺失字段，避免把缺失值当零。
 * @param metrics - 宿主返回的聚合指标，可能缺失。
 * @param projects - 当前已加载的授权项目卡，未返回时不做推导。
 * @returns 合并后的指标，仍无法推导的字段保持缺失。
 */
export function effectiveProjectMetrics(
  metrics: ProjectHomeMetrics | undefined,
  projects: readonly ProjectCardData[] | undefined,
): ProjectHomeMetrics | undefined {
  if (projects === undefined) return metrics
  const progressValues = projects
    .map(project => finiteNumber(project.progressPercent))
    .filter((value): value is number => value !== undefined)
  const avgProgress = metrics?.avgProgress ?? (progressValues.length === 0
    ? undefined
    : Math.round(progressValues.reduce((total, value) => total + value, 0) / progressValues.length * 10) / 10)
  const overdueMilestones = metrics?.overdueMilestones ?? sumComplete(projects, project => project.overdueMilestones)
  const overdueProjects = metrics?.overdueProjects ?? (projects.length > 0
    && projects.every(project => finiteNumber(project.overdueMilestones) !== undefined)
    ? projects.filter(project => (project.overdueMilestones ?? 0) > 0).length
    : undefined)
  return {
    ...metrics,
    total: metrics?.total ?? projects.length,
    active: metrics?.active ?? projects.filter(project => project.status === 'active').length,
    completed: metrics?.completed ?? projects.filter(project => project.status === 'completed').length,
    riskHigh: metrics?.riskHigh ?? projects.filter(project => project.riskLevel === 'high').length,
    riskMedium: metrics?.riskMedium ?? projects.filter(project => project.riskLevel === 'medium').length,
    ...(avgProgress === undefined ? {} : { avgProgress }),
    milestoneDone: metrics?.milestoneDone ?? sumComplete(projects, project => project.milestoneDone),
    milestoneTotal: metrics?.milestoneTotal ?? sumComplete(projects, project => project.milestoneTotal),
    overdueMilestones,
    overdueProjects,
    contractTotal: metrics?.contractTotal ?? sumComplete(projects, project => project.contractAmount),
    budgetTotal: metrics?.budgetTotal ?? sumComplete(projects, project => project.budgetTotal ?? project.budgetAmount),
    actualTotal: metrics?.actualTotal ?? sumComplete(projects, project => project.actualTotal),
    laborHours: metrics?.laborHours ?? sumComplete(projects, project => project.laborHours),
    laborCost: metrics?.laborCost ?? sumComplete(projects, project => project.laborCost),
  }
}
