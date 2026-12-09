/** 岗位菜单展示策略：真实岗位/角色匹配本地导航画像，多岗位取并集；不授予后台数据权限或依赖网络。 */
import { menuForRole } from './position-menus.ts'
import { assembleSections, type MenuSection } from './menu-model.ts'
import type { RoleId, ViewId } from './model.ts'
const centers: readonly ViewId[] = ['procurement-center', 'material-center', 'quality-center', 'finance-center', 'human-center']
const specialties: Partial<Record<RoleId, readonly ViewId[]>> = {
  procurement: ['procurement-center', 'material-center'], hr: ['human-center'],
  quality: ['quality-center'], assurance: ['quality-center'],
  equipment: ['material-center'], operator: ['material-center'],
}
const patterns: readonly (readonly [RoleId, RegExp])[] = [
  ['executive', /管理层|管理员|总经理|董事|CEO|shaoshi_(admin|management)/iu],
  ['procurement', /采购|procurement|purchas/iu], ['hr', /人力|人事|\bhr\b|human.resource/iu],
  ['quality', /质量|品质|quality/iu], ['project', /项目|研发|工程|技术|project|engineer/iu],
  ['equipment', /设备|仓储|仓管|物资|equipment|warehouse/iu],
]
/** 测试模式显示全部注册菜单；受控模式身份未就绪时只显示公共导航。 */
export function visibleRoleMenus(enforce: boolean, roles: readonly string[],
  positions: readonly string[], live: boolean): readonly MenuSection[] {
  const all = assembleSections({ archetype: 'management', landing: 'dashboard', pinned: [], hidden: [] })
  if (!enforce) return all
  const source = [...roles, ...positions].join(' ')
  const matched = live ? patterns.filter(([, pattern]) => pattern.test(source)).map(([role]) => role) : []
  const finance = live && /财务|会计|finance|accountant/iu.test(source)
  const ids = new Set<ViewId>()
  for (const role of matched) {
    for (const section of menuForRole(role)) {
      for (const entry of section.entries) {
        if (!centers.includes(entry.id) || specialties[role] === undefined || specialties[role].includes(entry.id)) ids.add(entry.id)
      }
    }
  }
  if (finance) ids.add('finance-center')
  return all.map(section => section.id !== 'business' ? section : { ...section, entries: section.entries.filter(entry => ids.has(entry.id)) })
}
