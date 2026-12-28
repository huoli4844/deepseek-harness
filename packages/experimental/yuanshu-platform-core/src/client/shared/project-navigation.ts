/** 项目详情页签常量与文案；导航与项目工作台共用，不依赖页面实现。 */
import type { WorkbenchT } from '../app/page-api.ts'

/** 旧版项目详情入口页签。 */
export type LegacyProjectDetailTab = 'cost' | 'procurement' | 'progress' | 'relations' | 'documents'

/** 面向项目经理的详情入口，默认先看概览。 */
export type ProjectDetailTab = LegacyProjectDetailTab | 'overview' | 'milestones' | 'tasks' | 'governance' | 'delivery'
const detailTabKeys: Record<ProjectDetailTab, true> = {
  overview: true, milestones: true, tasks: true, governance: true, delivery: true,
  cost: true, procurement: true, progress: true, relations: true, documents: true,
}
/** 项目详情页签的固定顺序。 */
export const projectDetailTabs: readonly ProjectDetailTab[] = Object.keys(detailTabKeys)
  .filter((key): key is ProjectDetailTab => key in detailTabKeys)

/**
 * 返回项目详情页签文案；旧版页签沿用字典文案。
 * @param tab - 详情页签。
 * @param t - 文案翻译函数。
 * @returns 页签展示名称。
 */
export function projectDetailTabLabel(tab: ProjectDetailTab, t: WorkbenchT): string {
  switch (tab) {
    case 'overview': return '项目概览'
    case 'milestones': return '项目里程碑'
    case 'tasks': return '任务执行'
    case 'governance': return '风险与变更'
    case 'delivery': return '交付与验收'
    default: return t(`prj.detail.${tab}`)
  }
}
