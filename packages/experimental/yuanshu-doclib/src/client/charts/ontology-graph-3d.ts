/** 企业本体图谱三维布局与投影：把二维本体坐标映射到球形体积内并做透视投影；纯函数，不依赖 Canvas 或 React。 */

/** 本体实体类别。 */
export type OntologyNodeCategory = 'process' | 'object' | 'state'

/** 三维空间中的归一化坐标。 */
export interface GraphPoint3D {
  readonly x: number
  readonly y: number
  readonly z: number
}

/** 投影后的屏幕坐标与深度。 */
export interface ProjectedGraphPoint {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly scale: number
}

/** 参与布局的二维本体节点。 */
export interface GraphLayoutNode {
  readonly id: number
  readonly category: OntologyNodeCategory
  readonly x: number
  readonly y: number
}

/** 观察角度与缩放。 */
export interface GraphViewOrientation {
  readonly yaw: number
  readonly pitch: number
  readonly zoom: number
}

function hashUnit(id: number): number {
  let value = Math.imul(id + 1, 2654435761) >>> 0
  value ^= value >>> 15
  value = Math.imul(value, 2246822519) >>> 0
  value ^= value >>> 13
  return (value >>> 0) / 0xffffffff
}

function median(values: readonly number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((left, right) => left - right)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

/**
 * 把二维本体布局映射到球形三维体积内：保留平面方向分布，用径向排名铺开球面方向，并把节点按确定性半径填充到球体内部与表层。
 * @param nodes - 当前要显示的二维本体节点。
 * @returns 以节点编号索引的归一化三维坐标。
 */
export function layoutOntologyGraph3D(
  nodes: readonly GraphLayoutNode[],
): ReadonlyMap<number, GraphPoint3D> {
  const points = new Map<number, GraphPoint3D>()
  const first = nodes[0]
  if (first === undefined) return points
  const centerX = median(nodes.map(node => node.x))
  const centerY = median(nodes.map(node => node.y))
  const planar = nodes.map((node) => {
    const dx = node.x - centerX
    const dy = node.y - centerY
    const radius = Math.hypot(dx, dy)
    const angle = radius < 0.0001 ? hashUnit(node.id * 5 + 3) * Math.PI * 2 : Math.atan2(dy, dx)
    return { node, radius, angle }
  })
  const order = planar
    .map((_, index) => index)
    .sort((left, right) => (planar[left]?.radius ?? 0) - (planar[right]?.radius ?? 0) || left - right)
  const ranks = new Map<number, number>()
  order.forEach((nodeIndex, rank) => { ranks.set(nodeIndex, rank) })
  const total = Math.max(planar.length, 1)
  for (const [index, item] of planar.entries()) {
    const fraction = ((ranks.get(index) ?? 0) + 0.5) / total
    const theta = Math.acos(1 - 2 * fraction)
    const phi = item.angle + (hashUnit(item.node.id * 3 + 11) - 0.5) * 0.35
    const radius = 0.08 + 0.92 * Math.pow(hashUnit(item.node.id * 7 + 23), 0.72)
    const ring = Math.sin(theta) * radius
    points.set(item.node.id, {
      x: Math.cos(phi) * ring,
      y: Math.cos(theta) * radius,
      z: Math.sin(phi) * ring,
    })
  }
  return points
}

/**
 * 按当前观察角度把归一化三维点投影到屏幕。
 * @param point - 归一化三维坐标。
 * @param view - 偏航角、俯仰角与缩放。
 * @param width - 画布逻辑宽度。
 * @param height - 画布逻辑高度。
 * @returns 屏幕坐标、深度与透视缩放。
 */
export function projectOntologyPoint(
  point: GraphPoint3D, view: GraphViewOrientation, width: number, height: number,
): ProjectedGraphPoint {
  const cosYaw = Math.cos(view.yaw), sinYaw = Math.sin(view.yaw)
  const x1 = point.x * cosYaw + point.z * sinYaw
  const z1 = point.z * cosYaw - point.x * sinYaw
  const cosPitch = Math.cos(view.pitch), sinPitch = Math.sin(view.pitch)
  const y1 = point.y * cosPitch - z1 * sinPitch
  const z2 = z1 * cosPitch + point.y * sinPitch
  const scale = 1 / (1 - z2 * 0.17)
  const radius = Math.min(width, height) * 0.4 * view.zoom
  return {
    x: width / 2 + x1 * radius * scale,
    y: height / 2 + y1 * radius * scale,
    z: z2,
    scale,
  }
}

/**
 * 把屏幕位移换算成固定深度平面上的三维位移，用于拖动节点。
 * @param dx - 屏幕横向位移（逻辑像素）。
 * @param dy - 屏幕纵向位移（逻辑像素）。
 * @param depth - 节点当前深度，用于抵消透视缩放。
 * @param view - 当前观察角度与缩放。
 * @param width - 画布逻辑宽度。
 * @param height - 画布逻辑高度。
 * @returns 世界坐标中的三维位移。
 */
export function unprojectScreenDelta(
  dx: number, dy: number, depth: number, view: GraphViewOrientation, width: number, height: number,
): GraphPoint3D {
  const radius = Math.max(1, Math.min(width, height) * 0.4 * view.zoom)
  const scale = 1 / (1 - depth * 0.17)
  const vx = dx / (radius * scale)
  const vy = dy / (radius * scale)
  const cosPitch = Math.cos(view.pitch), sinPitch = Math.sin(view.pitch)
  const z1 = -vy * sinPitch
  const worldY = vy * cosPitch
  const cosYaw = Math.cos(view.yaw), sinYaw = Math.sin(view.yaw)
  return {
    x: vx * cosYaw - z1 * sinYaw,
    y: worldY,
    z: vx * sinYaw + z1 * cosYaw,
  }
}
