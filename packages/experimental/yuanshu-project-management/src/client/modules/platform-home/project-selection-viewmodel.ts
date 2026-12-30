/** 项目选择与详情值的纯计算；缺失数据保持占位，不推算回款和利润。 */
import type { ProjectCardData } from './ProjectCardList.tsx'
import { projectDetailTabs as sharedProjectDetailTabs, projectDetailTabLabel } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { LegacyProjectDetailTab, ProjectDetailTab } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
export { projectDetailTabLabel }
export type { LegacyProjectDetailTab, ProjectDetailTab }

/** 项目详情只保留项目档案、里程碑、成本、采购与干系人页签；任务、风险、交付与文档由一级页签承担，避免重复导航。 */
export const projectDetailTabs: readonly ProjectDetailTab[] = sharedProjectDetailTabs.filter(tab =>
  tab === 'overview' || tab === 'milestones' || tab === 'cost' || tab === 'procurement' || tab === 'relations')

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
