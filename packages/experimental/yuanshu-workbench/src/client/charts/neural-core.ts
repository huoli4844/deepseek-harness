/** 中心能量球的共享图元；只表现光轨与空间层次，不承载业务数据或外部图片。 */
import { graphic, type ECharts } from 'echarts/core'
import { projectNeural } from './neural-geometry.ts'

/** 球面与轨道使用共享引擎内的稳定图元。 */
export function coreShapes() {
  return [
    ...Array.from({ length: 7 }, (_, i) => ({ type: 'circle', name: `core-cloud-${i}`, silent: true, z: 9, shape: {} })),
    { type: 'circle', name: 'core-halo', silent: true, z: 11, shape: {} },
    { type: 'circle', name: 'core-globe', silent: true, z: 12, shape: {} },
    ...Array.from({ length: 144 }, (_, i) => ({ type: 'line', name: `core-orbit-${i}`, silent: true, z: 13, shape: {} })),
    ...Array.from({ length: 6 }, (_, i) => ({ type: 'circle', name: `core-signal-${i}`, silent: true, z: 14, shape: {} })),
  ]
}

/** 六条倾斜光轨在球体内部运行，深度控制亮度与遮挡感。 */
export function bindCore(instance: ECharts) {
  const lines: graphic.Line[] = [], dots: graphic.Circle[] = [], clouds: graphic.Circle[] = []
  let globe: graphic.Circle | undefined, halo: graphic.Circle | undefined
  instance.getZr().storage.traverse((shape) => {
    const cloud = /^core-cloud-(\d+)$/.exec(shape.name)
    if (cloud && shape instanceof graphic.Circle) clouds[Number(cloud[1])] = shape
    const orbit = /^core-orbit-(\d+)$/.exec(shape.name), signal = /^core-signal-(\d+)$/.exec(shape.name)
    if (orbit && shape instanceof graphic.Line) lines[Number(orbit[1])] = shape
    if (signal && shape instanceof graphic.Circle) dots[Number(signal[1])] = shape
    if (shape.name === 'core-globe' && shape instanceof graphic.Circle) globe = shape
    if (shape.name === 'core-halo' && shape instanceof graphic.Circle) halo = shape
  })
  const haloFill = new graphic.RadialGradient(0.5, 0.5, 0.5, [
    { offset: 0, color: '#16597588' }, { offset: 0.6, color: '#12608a25' }, { offset: 1, color: 'transparent' },
  ])
  const globeFill = new graphic.RadialGradient(0.34, 0.28, 0.8, [
    { offset: 0, color: '#25617caa' }, { offset: 0.5, color: '#0a284dcc' }, { offset: 1, color: '#020c26ee' },
  ])
  // 缓存柔光渐变，避免逐帧模糊计算；云团缓慢漂移，不遮挡业务节点。
  const cloudFills = ['#55bfe8', '#9075dc'].map(tint => new graphic.RadialGradient(0.5, 0.5, 0.5, [
    { offset: 0, color: `${tint}38` }, { offset: 0.45, color: `${tint}18` }, { offset: 1, color: 'transparent' },
  ]))
  return (cx: number, cy: number, radius: number, angle: number, colors: readonly string[]): void => {
    clouds.forEach((cloud, index) => {
      const phase = index * Math.PI * 2 / clouds.length + angle * 0.035
      cloud.setShape({ cx: cx + Math.cos(phase) * radius * 1.02,
        cy: cy + Math.sin(phase) * radius * 0.58, r: radius * (0.85 + index % 3 * 0.15) })
      cloud.setStyle({ fill: cloudFills[index % 2] ?? 'transparent', opacity: 0.7 + Math.sin(angle * 0.15 + index) * 0.12 })
    })
    const cyan = colors[0] ?? '#35e0ff', blue = colors[1] ?? cyan, violet = colors[4] ?? cyan
    halo?.setShape({ cx, cy, r: radius * 1.5 })
    halo?.setStyle({ fill: haloFill })
    globe?.setShape({ cx, cy, r: radius })
    globe?.setStyle({ fill: globeFill, stroke: cyan, lineWidth: 0.8, shadowBlur: 18, shadowColor: blue })
    const point = (ring: number, t: number) => projectNeural({ x: Math.cos(t),
      y: Math.sin(t) * Math.cos(ring * 0.47 + 0.3), z: Math.sin(t) * Math.sin(ring * 0.47 + 0.3) },
    angle * 0.18 + ring * 0.5, 0.3, radius * (0.57 + ring * 0.065), cx, cy)
    lines.forEach((line, index) => {
      const ring = Math.floor(index / 24), segment = index % 24, t = segment / 24 * Math.PI * 2
      const a = point(ring, t), b = point(ring, t + Math.PI * 2 / 24)
      line.setShape({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })
      const pulse = (segment / 24 - angle * (0.13 + ring * 0.018) + ring + 100) % 1
      line.setStyle({ stroke: ring % 3 === 0 ? violet : cyan, opacity: pulse < 0.15 ? 0.95 : a.z > 0 ? 0.33 : 0.12,
        lineWidth: pulse < 0.15 ? 1.7 : 0.7, shadowBlur: pulse < 0.15 ? 8 : 0, shadowColor: cyan })
    })
    dots.forEach((dot, ring) => {
      const p = point(ring, angle * (0.8 + ring * 0.13) + ring)
      dot.setShape({ cx: p.x, cy: p.y, r: 2 })
      dot.setStyle({ fill: cyan, shadowBlur: 12, shadowColor: cyan })
    })
  }
}
