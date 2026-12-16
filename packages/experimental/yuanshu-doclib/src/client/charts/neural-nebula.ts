/** 神经星云的装饰粒子层；只生成非业务背景纹理，不计入业务节点数，不承载消息或执行动作。 */
import { graphic, type ECharts } from 'echarts/core'
import { projectNeural } from './neural-geometry.ts'
import type { NeuralTheme } from './neural-theme.ts'

const count = 360

/** 固定粒子标识，更新投影时复用图元，避免反复创建。 */
export function nebulaShapes() {
  return Array.from({ length: count }, (_, index) => ({ type: 'circle', name: `neural-dust-${index}`,
    silent: true, z: -1, shape: { cx: 0, cy: 0, r: 0 } }))
}

/** 从统一图表引擎绑定已创建的纹理粒子。 */
export function bindNebula(instance: ECharts) {
  const dots: graphic.Circle[] = []
  instance.getZr().storage.traverse((shape) => {
    const match = /^neural-dust-(\d+)$/.exec(shape.name)
    if (match && shape instanceof graphic.Circle) dots[Number(match[1])] = shape
  })
  const geometry = Array.from({ length: count }, (_, index) => {
    const angle = index * 2.39996323
    const radius = 0.12 + Math.sqrt(index / count) * 1.12
    const arm = angle + radius * 2.8
    return { x: Math.cos(arm) * radius, y: Math.sin(arm) * radius * 0.65,
      z: Math.sin(index * 1.73) * 0.26 + Math.cos(arm * 2) * 0.2 }
  })
  return (yaw: number, pitch: number, radius: number, cx: number, cy: number, colors: readonly string[],
    theme: NeuralTheme): void => {
    const light = !theme.dark
    dots.forEach((dot, index) => {
      const point = geometry[index]
      if (!point) return
      const projected = index < 240 ? projectNeural(point, yaw, pitch, radius, cx, cy)
        : { x: (Math.sin(index * 127.1) * 0.5 + 0.5) * instance.getWidth(),
          y: (Math.sin(index * 311.7) * 0.5 + 0.5) * instance.getHeight(), z: -0.5 }
      const color = colors[index % 5 === 0 ? 4 : index % 3 === 0 ? 1 : 0] ?? colors[0] ?? 'transparent'
      dot.setShape({ cx: projected.x, cy: projected.y, r: index % 19 === 0 ? 2 : index % 4 === 0 ? 1.1 : 0.55 })
      dot.setStyle({ fill: color,
        opacity: (light ? 0.05 : 0.12) + (projected.z + 1) * (index % 7 === 0 ? (light ? 0.08 : 0.19) : (light ? 0.035 : 0.09)),
        shadowColor: color, shadowBlur: light ? 0 : index % 19 === 0 ? 10 : 0 })
    })
  }
}
