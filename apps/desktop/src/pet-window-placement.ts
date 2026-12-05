/** 独立桌宠的屏幕贴边布局；只计算窗口几何，不依赖 Electron 或界面状态。 */

/** 桌宠附近工具栏朝向屏幕内侧展开。 */
export type PetWindowEdge = 'top' | 'bottom' | 'left' | 'right'

interface Rect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** 根据拖动目标及屏幕工作区计算完整可见的窗口位置。 */
export function placePetWindow(targetX: number, targetY: number, windowSize: Rect, area: Rect): {
  readonly x: number
  readonly y: number
  readonly edge: PetWindowEdge
} {
  const distances = [
    { edge: 'top', distance: targetY - area.y },
    { edge: 'bottom', distance: area.y + area.height - targetY - 82 },
    { edge: 'left', distance: targetX - area.x },
    { edge: 'right', distance: area.x + area.width - targetX - 76 },
  ] as const
  const nearest = distances.reduce((best, candidate) => candidate.distance < best.distance ? candidate : best)
  const edge: PetWindowEdge = nearest.distance < 96 ? nearest.edge : 'bottom'
  const petX = edge === 'left' ? 8 : edge === 'right' ? windowSize.width - 84 : (windowSize.width - 76) / 2
  const petY = edge === 'top' ? 8 : edge === 'bottom' ? windowSize.height - 100 : (windowSize.height - 82) / 2
  const x = Math.min(Math.max(Math.round(targetX - petX), area.x), area.x + Math.max(0, area.width - windowSize.width))
  const y = Math.min(Math.max(Math.round(targetY - petY), area.y), area.y + Math.max(0, area.height - windowSize.height))
  return { x, y, edge }
}
