/** 浮窗几何与缩放方向；不依赖 React、存储或浏览器事件。 */

/** 浮窗在当前应用视口内的位置和尺寸。 */
export interface FloatingAssistantBounds {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** 四边与四角对应的缩放方向。 */
export type FloatingResizeEdge = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw'
