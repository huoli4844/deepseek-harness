/**
 * 侧栏面板显示偏好的持久化契约：浏览器本地存储读写与用户排序投影。
 * 只处理数据与纯函数，不依赖 React、插槽注册或网络。
 */
import type { SidebarPanelMetadata } from './contract/slots.ts'

/** 浏览器本地存储键；v1 结构为 `{ unpinned, order }` 两个字符串数组。 */
export const PANEL_DISPLAY_KEY = 'dsh.sidebar.panel-display.v1'

/** 同窗口内广播侧栏显示偏好变化，供个人配置同步等外部模块监听；跨标签页由 storage 事件通知。 */
export const PANEL_DISPLAY_EVENT = 'dsh:sidebar-panel-display-changed'

/** 用户对侧栏面板启动器的显示偏好。 */
export interface PanelDisplay {
  /** 从侧栏隐藏（取消固定）的面板 id；未注册的面板 id 保留。 */
  readonly unpinned: readonly string[]
  /** 用户显式排序的面板 id；未列出的面板保持注册顺序排在其后。 */
  readonly order: readonly string[]
  /** 是否隐藏「更多」菜单启动器；默认显示。 */
  readonly moreHidden: boolean
}

const NO_PANELS: readonly string[] = []

const DEFAULT_DISPLAY: PanelDisplay = { unpinned: NO_PANELS, order: NO_PANELS, moreHidden: false }

/** 解析一个可能损坏的 id 数组；非法条目直接丢弃。 */
function parseIds(value: unknown): readonly string[] {
  if (!Array.isArray(value)) return NO_PANELS
  return value.filter((entry): entry is string => typeof entry === 'string')
}

/**
 * 从浏览器本地存储读取显示偏好；无存储、隐私模式或结构非法时返回默认值。
 * @returns 已解析的偏好，失败时为空偏好。
 */
export function loadPanelDisplay(): PanelDisplay {
  if (typeof localStorage === 'undefined') return DEFAULT_DISPLAY
  let raw: string | null
  try { raw = localStorage.getItem(PANEL_DISPLAY_KEY) } catch { raw = null }
  if (raw === null) return DEFAULT_DISPLAY
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_DISPLAY
    const record = parsed as Record<string, unknown>
    return { unpinned: parseIds(record.unpinned), order: parseIds(record.order), moreHidden: record.moreHidden === true }
  } catch { return DEFAULT_DISPLAY }
}

/**
 * 写入显示偏好到浏览器本地存储。
 * @param display - 待持久化的偏好。
 */
export function savePanelDisplay(display: PanelDisplay): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(PANEL_DISPLAY_KEY, JSON.stringify({
      unpinned: [...display.unpinned], order: [...display.order], moreHidden: display.moreHidden,
    }))
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(PANEL_DISPLAY_EVENT))
  } catch { /* 隐私模式或配额拒绝写入：放弃持久化，内存偏好继续生效 */ }
}

/**
 * 按用户排序投影面板列表：已排序的面板按用户顺序在前，
 * 未列出的面板保持注册顺序（入参已按注册 order 排好）排在其后。
 * @param panels - 已按注册顺序排好的面板列表。
 * @param order - 用户排序的面板 id。
 * @returns 投影后的面板列表；无用户排序时原样返回。
 */
export function sortPanelsByUserOrder(
  panels: readonly SidebarPanelMetadata[], order: readonly string[],
): readonly SidebarPanelMetadata[] {
  if (order.length === 0) return panels
  const rank = new Map(order.map((id, index) => [id, index]))
  const unranked = order.length
  // Array.prototype.sort 为稳定排序：未列出面板保持原相对顺序。
  return [...panels].sort((a, b) => (rank.get(a.id) ?? unranked) - (rank.get(b.id) ?? unranked))
}
