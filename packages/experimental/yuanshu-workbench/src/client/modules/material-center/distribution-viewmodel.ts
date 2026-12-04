/** 分布几何纯投影：计算完整集合的占比与横条宽度，不依赖 React、网络或展示文案。 */
import type { MaterialPoint } from './model.ts'

/** 不截断尾部分类，零分母不产生虚假扇区，百分比保留真实小占比。 */
export function distributionRows(points: readonly MaterialPoint[]) {
  const total = points.reduce((sum, point) => sum + point.value, 0)
  const maximum = Math.max(0, ...points.map(point => point.value))
  let offset = 0
  return { total, rows: points.map((point, index) => {
    const share = total > 0 ? point.value / total * 100 : 0
    const start = offset
    offset += share
    return { point, index, share, offset: start, percent: `${share.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}%`,
      width: maximum > 0 ? point.value / maximum * 100 : 0 }
  }) }
}
