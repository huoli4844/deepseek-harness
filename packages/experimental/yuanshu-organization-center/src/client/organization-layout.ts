/** 组织架构两栏宽度：左侧组织树可拖动调宽，范围夹取并持久化到本机 localStorage。 */

/** 组织树栏宽最小值与最大值（像素）。 */
export const ORG_TREE_WIDTH_MIN = 180
/** 组织树栏宽最大值。 */
export const ORG_TREE_WIDTH_MAX = 560
/** 组织树栏默认宽度。 */
export const ORG_TREE_WIDTH_DEFAULT = 260

/** 组织树栏宽配置的 localStorage 键。 */
const ORG_TREE_WIDTH_KEY = 'yuanshu-organization-tree-width'

/**
 * 把组织树栏宽夹到允许区间并取整。
 * @param px - 目标宽度（像素）。
 * @returns 夹取后的宽度。
 */
export function clampOrgTreeWidth(px: number): number {
  return Math.min(ORG_TREE_WIDTH_MAX, Math.max(ORG_TREE_WIDTH_MIN, Math.round(px)))
}

/**
 * 读取已保存的组织树栏宽；存储不可用或值非法时回退默认宽度。
 * @returns 当前栏宽（像素）。
 */
export function loadOrgTreeWidth(): number {
  try {
    const raw = window.localStorage.getItem(ORG_TREE_WIDTH_KEY)
    if (raw === null || raw === '') return ORG_TREE_WIDTH_DEFAULT
    const value = Number(raw)
    return Number.isFinite(value) ? clampOrgTreeWidth(value) : ORG_TREE_WIDTH_DEFAULT
  } catch {
    return ORG_TREE_WIDTH_DEFAULT
  }
}

/**
 * 持久化组织树栏宽；存储不可用时静默放弃。
 * @param px - 当前栏宽（像素）。
 */
export function saveOrgTreeWidth(px: number): void {
  try {
    window.localStorage.setItem(ORG_TREE_WIDTH_KEY, String(clampOrgTreeWidth(px)))
  } catch { /* 配额或隐私模式下放弃持久化，不影响拖动 */ }
}
