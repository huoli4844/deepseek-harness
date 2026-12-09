/** 神经网络的空间投影；只处理坐标和旋转，不依赖界面、业务数据或图表引擎。 */
export interface NeuralPoint { readonly x: number; readonly y: number; readonly z: number }

/** 将空间节点旋转为屏幕坐标，保留深度用于前后层次。 */
export function projectNeural(point: NeuralPoint, yaw: number, pitch: number, radius: number,
  cx: number, cy: number): NeuralPoint {
  const x = point.x * Math.cos(yaw) + point.z * Math.sin(yaw)
  const depth = point.z * Math.cos(yaw) - point.x * Math.sin(yaw)
  const y = point.y * Math.cos(pitch) - depth * Math.sin(pitch)
  const z = depth * Math.cos(pitch) + point.y * Math.sin(pitch)
  const scale = 1 / (1 - z * 0.14)
  return { x: cx + x * radius * scale, y: cy + y * radius * scale, z }
}

/** 在两点间取得匀速传输位置，进度限制在当前线段。 */
export function neuralPacket(from: NeuralPoint, to: NeuralPoint, progress: number): NeuralPoint {
  const t = Math.max(0, Math.min(1, progress))
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t,
    z: from.z + (to.z - from.z) * t }
}

/** 信息包只传输一次，到达后隐藏；不会通过取模再次出发。 */
export function neuralTransit(elapsed: number): { readonly visible: boolean; readonly progress: number } {
  return { visible: elapsed >= 0 && elapsed < 1800, progress: Math.max(0, Math.min(1, elapsed / 1800)) }
}
