/** 协同图的球面视觉层；共享图表引擎维护三维经纬网投影，不包含业务数据或独立Canvas。 */
import { graphic, type ECharts } from 'echarts/core'

interface Point { readonly x: number; readonly y: number; readonly z: number }

function project(latitude: number, longitude: number, angle: number, radius: number, cx: number, cy: number): Point {
  const x = Math.cos(latitude) * Math.cos(longitude + angle)
  const depth = Math.cos(latitude) * Math.sin(longitude + angle)
  const y = Math.sin(latitude)
  const tiltedY = y * 0.94 - depth * 0.34
  const z = y * 0.34 + depth * 0.94
  const scale = 1 / (1 - z * 0.16)
  return { x: cx + x * radius * scale, y: cy + tiltedY * radius * scale, z }
}

/** 更新同一组共享引擎图元，不重复设置图表选项，避免打断正在传输的信息流。 */
export function mountAgentSphere(instance: ECharts, element: HTMLElement, motion: boolean, color: () => string): {
  readonly refresh: () => void
  readonly dispose: () => void
} {
  let angle = 0
  instance.setOption({ graphic: [{ id: 'agent-sphere', type: 'group', silent: true, children: [
    ...Array.from({ length: 146 }, (_, index) => ({ id: `sphere-dot-${index}`, name: `sphere-dot-${index}`,
      type: 'circle', silent: true, z: 0, shape: { cx: 0, cy: 0, r: 0 } })),
    ...Array.from({ length: 432 }, (_, index) => ({ id: `sphere-link-${index}`, name: `sphere-link-${index}`,
      type: 'line', silent: true, z: 0, shape: { x1: 0, y1: 0, x2: 0, y2: 0 } })),
  ] }] })
  const refresh = (): void => {
    const radius = Math.min(instance.getWidth() * 0.205, instance.getHeight() * 0.28)
    const cx = instance.getWidth() / 2, cy = (instance.getHeight() - 12) / 2
    const points = Array.from({ length: 144 }, (_, index) => project((Math.floor(index / 18) - 3.5) * Math.PI / 9,
      index % 18 * Math.PI / 9, angle, radius, cx, cy))
    instance.getZr().storage.getDisplayList(true).forEach((shape) => {
      const dot = /^sphere-dot-(\d+)$/.exec(shape.name)
      const link = /^sphere-link-(\d+)$/.exec(shape.name)
      if (dot && shape instanceof graphic.Circle) {
        const index = Number(dot[1]), point = points[index]
        shape.setShape(point ? { cx: point.x, cy: point.y, r: point.z > 0 ? 1.9 : 1 }
          : { cx, cy, r: radius * (index === 144 ? 1 : 0.48) })
        shape.attr('style', point ? { fill: color(), opacity: 0.2 + (point.z + 1) * 0.33,
          shadowBlur: 6, shadowColor: color() }
          : { fill: 'transparent', stroke: color(), lineWidth: 1, opacity: 0.5, shadowBlur: 18, shadowColor: color() })
      }
      if (!link || !(shape instanceof graphic.Line)) return
      const number = Number(link[1]), index = Math.floor(number / 3), point = points[index]
      const row = Math.floor(index / 18), column = index % 18
      const target = [points[row * 18 + (column + 1) % 18], points[index + 18], points[index + 19]][number % 3]
      shape.ignore = !point || !target
      if (!point || !target) return
      shape.setShape({ x1: point.x, y1: point.y, x2: target.x, y2: target.y })
      shape.attr('style', { stroke: color(), lineWidth: 0.65, opacity: (0.2 + (point.z + 1) * 0.33) * 0.55 })
    })
  }
  refresh()
  const timer = motion ? setInterval(() => {
    if (document.hidden || !element.closest('[data-brain-panel]')?.classList.contains('is-active')) return
    angle += 0.014
    refresh()
  }, 60) : undefined
  return { refresh, dispose: () => { if (timer) clearInterval(timer) } }
}
