import type { WorkbenchT } from '../../app/page-api.ts'
/** 项目选择与详情值的纯计算；缺失数据保持占位，不推算回款和利润。 */
import type { ProjectCardData } from './ProjectCardList.tsx'

export type LegacyProjectDetailTab = 'cost' | 'procurement' | 'progress' | 'relations' | 'documents'

/** 面向项目经理的详情入口，默认先看概览。 */
export type ProjectDetailTab = LegacyProjectDetailTab | 'overview' | 'milestones' | 'tasks' | 'governance' | 'delivery'
const detailTabKeys: Record<ProjectDetailTab, true> = {
  overview: true, milestones: true, tasks: true, governance: true, delivery: true,
  cost: true, procurement: true, progress: true, relations: true, documents: true,
}
export const projectDetailTabs: readonly ProjectDetailTab[] = Object.keys(detailTabKeys)
  .filter((key): key is ProjectDetailTab => key in detailTabKeys)

/** 选择有效项目：首次显示第一张，列表更新时沿用仍存在的项目。 */
export function selectedProject(cards: readonly ProjectCardData[], code: string | undefined): ProjectCardData | undefined {
  return cards.find(card => card.code === code) ?? cards[0]
}

/** 金额来自后台元单位字段，缺失时不制造数值。 */
export function projectAmount(value: number | undefined): string {
  return value === undefined ? '— — —' : `¥${value.toLocaleString('zh-CN')}`
}

/** 只有预算与已发生成本都存在且预算大于零时才计算执行率。 */
export function costExecutionRate(card: ProjectCardData): number | undefined {
  const budget = card.budgetTotal ?? card.budgetAmount
  return budget !== undefined && budget > 0 && card.actualTotal !== undefined
    ? Math.round(card.actualTotal / budget * 100)
    : undefined
}

/** 保留原有页签文案，新增管理专题使用中文名称。 */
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
