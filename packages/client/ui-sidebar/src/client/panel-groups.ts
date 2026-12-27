/** 导航分组投影：按首次出现顺序聚合面板，不依赖 React、业务名称或网络。 */
import type { SidebarPanelMetadata } from './contract/slots.ts'

/** 一级面板或分组及其二级面板。 */
export type PanelNavigationEntry =
  | { readonly kind: 'panel'; readonly panel: SidebarPanelMetadata }
  | { readonly kind: 'group'; readonly id: string; readonly label: string; readonly panels: readonly SidebarPanelMetadata[] }

/**
 * 同一分组按首次出现的位置展示，组内保留原顺序。
 * @param panels - 已排序且对当前用户可见的面板。
 * @returns 独立面板和非空分组组成的两级导航。
 */
export function panelNavigation(panels: readonly SidebarPanelMetadata[]): readonly PanelNavigationEntry[] {
  const result: PanelNavigationEntry[] = []
  const groups = new Map<string, SidebarPanelMetadata[]>()
  for (const panel of panels) {
    if (!panel.group) { result.push({ kind: 'panel', panel }); continue }
    const members = groups.get(panel.group.id)
    if (members) { members.push(panel); continue }
    const first = [panel]
    groups.set(panel.group.id, first)
    result.push({ kind: 'group', id: panel.group.id, label: panel.group.label, panels: first })
  }
  return result
}
