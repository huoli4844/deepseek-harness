/** 左侧栏面板显示偏好与个人配置的桥接：读写 ui-sidebar 的本地存储键，并通过窗口事件双向通知。 */
import type { SidebarDisplayPreferences } from './model.ts'

/** 与 ui-sidebar `panel-display.ts` 共用的本地存储键与同窗口变更事件名。 */
export const SIDEBAR_DISPLAY_KEY = 'dsh.sidebar.panel-display.v1'
export const SIDEBAR_DISPLAY_EVENT = 'dsh:sidebar-panel-display-changed'

/** 未设置时的默认偏好：不隐藏面板、保持注册顺序、「更多」菜单显示。 */
export const defaultSidebarDisplay: SidebarDisplayPreferences = { unpinned: [], order: [], moreHidden: false }

/** 解析一个可能损坏的 id 数组；非法条目直接丢弃。 */
function parseIds(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return []
  return value.filter((entry): entry is string => typeof entry === 'string')
}

/** 校验并裁剪偏好对象；结构非法时返回 undefined。 */
export function parseSidebarDisplay(value: unknown): SidebarDisplayPreferences | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  const record = value as Record<string, unknown>
  return {
    unpinned: parseIds(record.unpinned),
    order: parseIds(record.order),
    moreHidden: record.moreHidden === true,
  }
}

/** 比较两份偏好内容是否一致。 */
export function sidebarDisplayEqual(a: SidebarDisplayPreferences, b: SidebarDisplayPreferences): boolean {
  const sameIds = (left: readonly string[], right: readonly string[]): boolean =>
    left.length === right.length && left.every((entry, index) => entry === right[index])
  return sameIds(a.unpinned, b.unpinned) && sameIds(a.order, b.order) && a.moreHidden === b.moreHidden
}

/** 读取本机侧栏偏好；缺失或损坏时返回默认值。 */
export function readSidebarDisplay(storage: Pick<Storage, 'getItem'> = globalThis.localStorage): SidebarDisplayPreferences {
  if (typeof storage === 'undefined') return defaultSidebarDisplay
  let raw: string | null
  try { raw = storage.getItem(SIDEBAR_DISPLAY_KEY) } catch { return defaultSidebarDisplay }
  if (raw === null) return defaultSidebarDisplay
  try { return parseSidebarDisplay(JSON.parse(raw)) ?? defaultSidebarDisplay } catch { return defaultSidebarDisplay }
}

/** 应用云端侧栏偏好到本机并通知同窗口的侧栏模块刷新；写入失败时保留现有界面状态。 */
export function writeSidebarDisplay(
  value: SidebarDisplayPreferences,
  storage: Pick<Storage, 'setItem'> = globalThis.localStorage,
): void {
  if (typeof storage === 'undefined') return
  try {
    storage.setItem(SIDEBAR_DISPLAY_KEY, JSON.stringify({
      unpinned: [...value.unpinned], order: [...value.order], moreHidden: value.moreHidden,
    }))
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(SIDEBAR_DISPLAY_EVENT))
  } catch { /* 浏览器存储受限：不改动当前界面状态。 */ }
}
