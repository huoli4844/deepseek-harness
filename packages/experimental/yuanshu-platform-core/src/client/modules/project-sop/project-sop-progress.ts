/** 项目阶段到 SOP 完成节点的保守映射；不读取接口或推断单个里程碑结果。 */
import type { ProjectCardData } from '../platform-home/ProjectCardList.tsx'
import { projectSopNodes, type ProjectSopStage } from './project-sop-model.ts'

/** 进入某阶段时能确认已结束的前置节点数量。 */
const COMPLETED_BEFORE_STAGE: Readonly<Record<string, number>> = {
  initiation: 1,
  planning: 2,
  design: 2,
  execution: 3,
  monitoring: 3,
  acceptance: 6,
  closure: 7,
}

/**
 * 根据当前项目阶段与状态标识已完成节点。
 * 采购、生产和交付缺少独立回执时，不因进入执行阶段就提前标绿。
 */
export function completedProjectSopStages(project: ProjectCardData | undefined): ReadonlySet<ProjectSopStage> {
  if (project === undefined || project.status === 'draft') return new Set()
  const count = project.status === 'closed' ? 8
    : project.status === 'completed' ? 7
      : COMPLETED_BEFORE_STAGE[project.stage] ?? 0
  return new Set(projectSopNodes.slice(0, count).map(node => node.id))
}
