/** 浮窗初始布局与八方向缩放；纯计算，不依赖 React、事件或存储。 */
import type { FloatingAssistantBounds, FloatingResizeEdge } from './floating-assistant-model.ts'

/** 窗口缩小后仍保持全部可见；最小尺寸不超过实际视口。 */
export function fitFloatingAssistant(value: FloatingAssistantBounds, width: number, height: number): FloatingAssistantBounds {
  const w = Math.max(1, width - 16), h = Math.max(1, height - 16)
  const sizeX = Math.min(w, Math.max(Math.min(320, w), value.width))
  const sizeY = Math.min(h, Math.max(Math.min(280, h), value.height))
  return { width: sizeX, height: sizeY, x: Math.max(8, Math.min(width - sizeX - 8, value.x)),
    y: Math.max(8, Math.min(height - sizeY - 8, value.y)) }
}

/** 首次使用在右侧留出边距，后续始终优先使用已保存的位置与尺寸。 */
export function initialFloatingAssistant(width: number, height: number): FloatingAssistantBounds {
  return fitFloatingAssistant({ x: width - 464, y: 80, width: 440, height: Math.min(640, height - 104) }, width, height)
}

/** 拖动边或角时固定相对边；达到最小尺寸或屏幕边界后停止该方向移动。 */
export function resizeFloatingAssistant(initial: FloatingAssistantBounds, edge: FloatingResizeEdge,
  dx: number, dy: number, width: number, height: number): FloatingAssistantBounds {
  const value = fitFloatingAssistant(initial, width, height)
  let left = value.x, top = value.y, right = left + value.width, bottom = top + value.height
  const minWidth = Math.min(320, Math.max(1, width - 16)), minHeight = Math.min(280, Math.max(1, height - 16))
  if (edge.includes('w')) left = Math.max(8, Math.min(right - minWidth, left + dx))
  if (edge.includes('e')) right = Math.min(width - 8, Math.max(left + minWidth, right + dx))
  if (edge.includes('n')) top = Math.max(8, Math.min(bottom - minHeight, top + dy))
  if (edge.includes('s')) bottom = Math.min(height - 8, Math.max(top + minHeight, bottom + dy))
  return { x: left, y: top, width: right - left, height: bottom - top }
}
