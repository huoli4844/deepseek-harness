/** 侧栏面板启动器的显示偏好：取消固定（隐藏入口）、用户排序与「更多」菜单显隐，持久化到浏览器本地存储。 */
import { createSnapshotStore, type ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import { loadPanelDisplay, savePanelDisplay } from './panel-display.ts'

/** Unpinned panel ids and their only mutation. */
export interface PanelPins {
  /** 隐藏（取消固定）的面板 id；未注册的面板 id 保留。 */
  readonly unpinned: ObservableSnapshot<readonly string[]>
  /** 用户排序的面板 id；未列出的面板保持注册顺序。 */
  readonly order: ObservableSnapshot<readonly string[]>
  /** 是否隐藏「更多」菜单启动器。 */
  readonly moreHidden: ObservableSnapshot<boolean>
  /**
   * 订阅任意偏好变化，供面板列表在排序变化后重新投影。
   * @param listener - 每次偏好变化后调用。
   * @returns 取消订阅的 disposer。
   */
  readonly subscribe: (listener: () => void) => () => void
  /**
   * Pin or unpin one panel launcher.
   * @param id - Panel id.
   * @param pinned - Whether the launcher is manually pinned.
   */
  readonly setPinned: (id: string, pinned: boolean) => void
  /**
   * 写回用户排序；只影响列出的面板，未列出的面板保持注册顺序。
   * @param ids - 按用户期望顺序排列的面板 id。
   */
  readonly setOrder: (ids: readonly string[]) => void
  /**
   * 显示或隐藏「更多」菜单启动器。
   * @param hidden - 是否隐藏。
   */
  readonly setMoreHidden: (hidden: boolean) => void
}

/** 两个 id 列表是否逐项相同（引用不同但内容不变时不重发布）。 */
function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((entry, index) => entry === b[index])
}

/**
 * Create the panel display-preference store; the snapshot keeps its reference until a value changes.
 * @returns 偏好快照与变更动作；初始值来自本地存储。
 */
export function createPanelPins(): PanelPins {
  const initial = loadPanelDisplay()
  const store = createSnapshotStore<{ unpinned: readonly string[]; order: readonly string[]; moreHidden: boolean }>({
    unpinned: initial.unpinned, order: initial.order, moreHidden: initial.moreHidden,
  })
  return {
    unpinned: { getSnapshot: () => store.getSnapshot().unpinned, subscribe: listener => store.subscribe(listener) },
    order: { getSnapshot: () => store.getSnapshot().order, subscribe: listener => store.subscribe(listener) },
    moreHidden: { getSnapshot: () => store.getSnapshot().moreHidden, subscribe: listener => store.subscribe(listener) },
    subscribe: listener => store.subscribe(listener),
    setPinned: (id, pinned) => {
      const current = store.getSnapshot()
      if (pinned !== current.unpinned.includes(id)) return
      const unpinned = pinned ? current.unpinned.filter(entry => entry !== id) : [...current.unpinned, id]
      store.set({ ...current, unpinned })
      savePanelDisplay({ unpinned, order: current.order, moreHidden: current.moreHidden })
    },
    setOrder: (ids) => {
      const current = store.getSnapshot()
      const order = [...ids]
      if (sameIds(current.order, order)) return
      store.set({ ...current, order })
      savePanelDisplay({ unpinned: current.unpinned, order, moreHidden: current.moreHidden })
    },
    setMoreHidden: (hidden) => {
      const current = store.getSnapshot()
      if (current.moreHidden === hidden) return
      store.set({ ...current, moreHidden: hidden })
      savePanelDisplay({ unpinned: current.unpinned, order: current.order, moreHidden: hidden })
    },
  }
}
