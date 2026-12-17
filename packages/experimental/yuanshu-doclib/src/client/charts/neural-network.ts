/** 可交互神经网络的共享图表层；负责空间投影、节点拖动与信号运动，不读取业务数据或执行调度。
 * 规模例外：挂载函数集中保存引擎句柄和监听器清理闭包，因此超过函数行数限制；
 * 内部绘图、动画和交互各自独立，下一次增加交互类型时将交互闭包拆为单独模块。
 */
import { graphic, type ECharts } from 'echarts/core'
import type { ChartSpec } from './model.ts'
import { neuralPacket, neuralTransit, projectNeural } from './neural-geometry.ts'
import { bindNebula, nebulaShapes } from './neural-nebula.ts'
import { bindCore, coreShapes } from './neural-core.ts'
import { readNeuralTheme, withAlpha, type NeuralTheme } from './neural-theme.ts'

type Network = Extract<ChartSpec, { kind: 'agent-network' }>
const categoryIndex: Readonly<Record<string, number>> = { equipment: 0, personnel: 3, department: 4, task: 1, workorder: 2, logistics: 6 }
const clusterIndex: Readonly<Record<string, number>> = {
  equipment: 0, personnel: 3, department: 4, task: 1, workorder: 2,
  logistics: 6, agent: 4, input: 1, activity: 0, decision: 2, output: 3,
}
const roleIndex = { brain: 0, agent: 4, input: 1, activity: 0, decision: 2, output: 3 }
/** 聚类图元固定预分配，切换聚合布局时只改显隐，不重建整个 graphic 组。 */
const CLUSTER_SLOTS = 16

/** 在同一个 ECharts 实例内绘制稳定拓扑；拖动空白旋转，Shift 拖动平移，滚轮缩放。 */
export function mountNeuralNetwork(instance: ECharts, element: HTMLElement, initial: Network,
  onSelect?: (index: number) => void): {
  readonly update: (spec: Network) => void
  readonly refresh: () => void
  readonly dispose: () => void
} {
  let spec = initial, yaw = 0, pitch = -0.12, zoom = 1, panX = 0, panY = 0, selected = 0
  let dirty = true, frame = 0, last = 0, packetAt = performance.now(), packetKey = ''
  /** 显示中心大脑球与“元枢-AI 领域智慧大脑”标题。 */
  const showCenter: boolean = true
  let nebula: ReturnType<typeof bindNebula> | undefined
  let drag: { x: number; y: number; index: number; moved: boolean; shift: boolean } | undefined
  const pinned = new Map<string, { x: number; y: number; z: number }>()
  const offsets = new Map<string, { x: number; y: number }>()
  const zr = instance.getZr()
  let theme: NeuralTheme = readNeuralTheme(element)
  let projected: { x: number; y: number; z: number }[] = []
  const points: graphic.Circle[] = [], texts: graphic.Text[] = [], links: graphic.Line[] = []
  const clusterHalos: graphic.Circle[] = [], clusterRings: graphic.Ellipse[][] = []
  const clusterLights: graphic.Circle[] = [], clusterLabels: graphic.Text[] = []
  const clusterFills = new Map<string, graphic.RadialGradient>()
  let packet: graphic.Circle | undefined, packetText: graphic.Text | undefined, coreTitle: graphic.Text | undefined
  let trail: graphic.Line | undefined
  let core: ReturnType<typeof bindCore> | undefined, geometryAt = 0, orbitTime = 0
  const color = (index: number): string => theme.colors[index] ?? theme.ink
  function palette(): void {
    theme = readNeuralTheme(element)
  }
  function build(): void {
    points.length = 0; texts.length = 0; links.length = 0; clusterHalos.length = 0
    clusterRings.length = 0; clusterLights.length = 0; clusterLabels.length = 0; clusterFills.clear()
    instance.setOption({ graphic: [{ id: 'neural-root', type: 'group', $action: 'replace', children: [
      ...nebulaShapes(),
      ...Array.from({ length: CLUSTER_SLOTS }, (_, i) => [
        { type: 'circle', name: `neural-cluster-halo-${i}`, silent: true, z: 1, shape: {} },
        { type: 'ellipse', name: `neural-cluster-ring-${i}-0`, silent: true, z: 2, shape: {} },
        { type: 'ellipse', name: `neural-cluster-ring-${i}-1`, silent: true, z: 2, shape: {} },
        { type: 'ellipse', name: `neural-cluster-ring-${i}-2`, silent: true, z: 2, shape: {} },
        { type: 'circle', name: `neural-cluster-light-${i}`, silent: true, z: 3, shape: {} },
        { type: 'text', name: `neural-cluster-label-${i}`, silent: true, z: 12 },
      ]).flat(),
      ...spec.edges.map((_, i) => ({ type: 'line', name: `neural-link-${i}`, silent: true, shape: {} })),
      ...spec.nodes.flatMap((_, i) => [
        { type: 'circle', name: `neural-point-${i}`, silent: true, z: 10, shape: {} },
        { type: 'text', name: `neural-text-${i}`, silent: true, z: 20 },
      ]),
      ...coreShapes(showCenter),
      { type: 'text', name: 'neural-title', silent: true, z: 30 },
      { type: 'circle', name: 'neural-packet', silent: true, z: 25, shape: { r: 3 } },
      { type: 'text', name: 'neural-packet-text', silent: true, z: 26 },
      { type: 'line', name: 'neural-trail', silent: true, z: 24, shape: {} },
    ] }] })
    zr.storage.traverse((shape) => {
      const match = /^neural-(point|text|link|fold)-(\d+)$/.exec(shape.name)
      if (match) {
        const index = Number(match[2])
        if (match[1] === 'point' && shape instanceof graphic.Circle) points[index] = shape
        if (match[1] === 'text' && shape instanceof graphic.Text) texts[index] = shape
        if (match[1] === 'link' && shape instanceof graphic.Line) links[index] = shape
      }
      if (shape.name === 'neural-title' && shape instanceof graphic.Text) coreTitle = shape
      if (shape.name === 'neural-packet' && shape instanceof graphic.Circle) packet = shape
      if (shape.name === 'neural-packet-text' && shape instanceof graphic.Text) packetText = shape
      if (shape.name === 'neural-trail' && shape instanceof graphic.Line) trail = shape
      const cluster = /^neural-cluster-(halo|ring|light|label)-(\d+)(?:-(\d+))?$/.exec(shape.name)
      if (cluster) {
        const index = Number(cluster[2]), slot = cluster[3] ? Number(cluster[3]) : 0
        if (cluster[1] === 'halo' && shape instanceof graphic.Circle) clusterHalos[index] = shape
        if (cluster[1] === 'ring' && shape instanceof graphic.Ellipse) {
          const rings = clusterRings[index] || (clusterRings[index] = [])
          rings[slot] = shape
        }
        if (cluster[1] === 'light' && shape instanceof graphic.Circle) clusterLights[index] = shape
        if (cluster[1] === 'label' && shape instanceof graphic.Text) clusterLabels[index] = shape
      }
    })
    nebula = bindNebula(instance)
    core = bindCore(instance)
    dirty = true
  }
  function clusterFill(tint: string): graphic.RadialGradient {
    const key = `${theme.dark ? 'dark' : 'light'}:${tint}`
    const cached = clusterFills.get(key)
    if (cached) return cached
    const fill = new graphic.RadialGradient(0.36, 0.3, 0.92, theme.dark
      ? [
        { offset: 0, color: withAlpha(tint, 0.44) }, { offset: 0.42, color: withAlpha(tint, 0.17) },
        { offset: 0.78, color: withAlpha(tint, 0.06) }, { offset: 1, color: withAlpha(tint, 0) },
      ]
      : [
        { offset: 0, color: withAlpha(tint, 0.13) }, { offset: 0.42, color: withAlpha(tint, 0.05) },
        { offset: 0.78, color: withAlpha(tint, 0.02) }, { offset: 1, color: withAlpha(tint, 0) },
      ])
    clusterFills.set(key, fill)
    return fill
  }
  function draw(): void {
    const cx = instance.getWidth() / 2 + panX, cy = instance.getHeight() / 2 + panY - 8
    const radius = Math.min(instance.getWidth() * 0.39, instance.getHeight() * 0.38) * zoom
    const showLabels = spec.showLabels !== false
    nebula?.(yaw * 0.7, pitch, radius, cx, cy, theme.colors, theme)
    for (let i = 0; i < CLUSTER_SLOTS; i++) {
      const cluster = spec.clusters?.[i], halo = clusterHalos[i], label = clusterLabels[i], light = clusterLights[i]
      const rings = clusterRings[i] || []
      if (!halo || !label) continue
      const hide = (): void => {
        halo.ignore = label.ignore = true
        rings.forEach((ring) => { ring.ignore = true })
        if (light) light.ignore = true
      }
      if (!cluster) { hide(); continue }
      const members = spec.nodes.filter(node => node.category === cluster.key && !node.hidden)
      if (!members.length) { hide(); continue }
      halo.ignore = false
      label.ignore = !showLabels
      rings.forEach((ring) => { ring.ignore = false })
      if (light) light.ignore = false
      const p = projectNeural(cluster, yaw, pitch, radius, cx, cy)
      const tint = color(clusterIndex[cluster.key] ?? 0)
      const depth = Math.max(-1, Math.min(1, p.z))
      const haloRadius = Math.max(16, cluster.radius * radius * (1 + depth * 0.18))
      const fill = clusterFill(tint)
      halo.setShape({ cx: p.x, cy: p.y, r: haloRadius })
      halo.setStyle({ fill, opacity: (theme.dark ? 0.58 : 0.36) + Math.max(0, p.z) * (theme.dark ? 0.34 : 0.22),
        shadowColor: tint, shadowBlur: theme.dark ? 34 + Math.max(0, p.z) * 16 : 8 })
      const ringSpecs = [
        { rx: haloRadius, ry: haloRadius * 0.34, rotation: yaw * 0.9, alpha: 0.32, dash: undefined },
        { rx: haloRadius * 0.4, ry: haloRadius * 0.88, rotation: yaw * 0.2 + 0.5, alpha: 0.18, dash: undefined },
        { rx: haloRadius * 0.72, ry: haloRadius * 0.24, rotation: -yaw * 0.7, alpha: 0.16, dash: [3, 5] },
      ]
      rings.forEach((ring, index) => {
        const shape = ringSpecs[index] ?? ringSpecs[0]
        if (!shape) return
        ring.setShape({ cx: p.x, cy: p.y, rx: shape.rx, ry: shape.ry })
        ring.attr({ rotation: shape.rotation, originX: p.x, originY: p.y })
        ring.setStyle({ stroke: tint, fill: 'transparent', lineWidth: index === 0 ? 1.1 : 0.8,
          opacity: shape.alpha + Math.max(0, p.z) * 0.22, lineDash: shape.dash ?? false })
      })
      if (light) {
        light.setShape({ cx: p.x - haloRadius * 0.26, cy: p.y - haloRadius * 0.3, r: Math.max(2, haloRadius * 0.075) })
        light.setStyle({ fill: theme.dark ? 'rgba(255,255,255,.62)' : withAlpha(theme.surface, 0.75),
          shadowColor: tint, shadowBlur: theme.dark ? 16 : 0, opacity: 0.4 + Math.max(0, p.z) * 0.35 })
      }
      label.attr({ x: p.x, y: p.y < cy ? p.y + haloRadius + 14 : p.y - haloRadius - 10, style: {
        text: `${cluster.label} · ${members.length}`, fill: tint, font: `11px ${theme.font}`,
        align: 'center', backgroundColor: theme.labelBg, borderColor: withAlpha(tint, theme.dark ? 0.5 : 0.35),
        borderWidth: 1, borderRadius: 4, padding: [2, 6], opacity: 0.78 + Math.max(0, p.z) * 0.22 } })
    }
    projected = spec.nodes.map((node) => {
      const p = projectNeural({ x: node.x, y: node.y, z: node.z ?? 0 }, yaw, pitch, radius, cx, cy)
      const fixed = pinned.get(node.key)
      if (fixed) return fixed
      const offset = offsets.get(node.key)
      return { x: p.x + (offset?.x ?? 0), y: p.y + (offset?.y ?? 0), z: p.z }
    })
    const lookup = new Map(spec.nodes.map((node, i) => [node.key, i]))
    spec.edges.forEach((edge, i) => {
      const a = projected[lookup.get(edge.source) ?? -1], b = projected[lookup.get(edge.target) ?? -1]
      const hidden = edge.hidden || spec.nodes[lookup.get(edge.source) ?? -1]?.hidden || spec.nodes[lookup.get(edge.target) ?? -1]?.hidden
      if (links[i]) links[i].ignore = !!hidden
      if (!a || !b || hidden) return
      links[i]?.setShape({ x1: a.x, y1: a.y, x2: b.x, y2: b.y })
      const highlighted = edge.highlighted === true
      links[i]?.setStyle({ stroke: edge.completed ? color(3) : color(1),
        opacity: edge.completed ? 0.82 : 0.3 + (a.z + b.z + 2) * 0.025,
        lineWidth: highlighted ? 2.2 : edge.completed ? 1.6 : 0.8,
        shadowBlur: 0, shadowColor: color(1) })
    })
    spec.nodes.forEach((node, i) => {
      const p = projected[i]
      if (points[i]) points[i].ignore = node.hidden === true || (node.role === 'brain' && !showCenter)
      if (node.hidden) { if (texts[i]) texts[i].ignore = true; return }
      let nodeColor = color(categoryIndex[node.category ?? ''] ?? roleIndex[node.role ?? 'activity'])
      if (node.severity === 'warning') nodeColor = color(2)
      if (node.severity === 'critical') nodeColor = color(5)
      if (!p) return
      const isBrain = node.role === 'brain', prominent = node.role === 'agent' || node.role === 'decision'
      points[i]?.setShape({ cx: p.x, cy: p.y,
        r: isBrain ? (showCenter ? 49 * zoom : 0) : i === selected ? 7.5 : node.highlighted ? 5.5 : prominent ? 5.5 : 3 })
      points[i]?.setStyle({ fill: isBrain ? 'transparent' : nodeColor, stroke: i === selected ? theme.ink : nodeColor,
        lineWidth: i === selected || node.highlighted ? 2 : 1, opacity: isBrain ? 0.45 : node.highlighted ? 1 : 0.55 + (p.z + 1) * 0.22,
        shadowBlur: theme.dark ? (prominent || i === selected || node.highlighted ? 12 : 3) : (i === selected ? 6 : 0),
        shadowColor: nodeColor })
      const showLabel = showLabels && (i === selected || (!spec.clusters?.length && (node.labelVisible ?? (node.role === 'agent' || node.active))))
      texts[i]?.attr({ x: p.x, y: p.y + (p.y > cy ? 14 : -22), ignore: isBrain || !showLabel,
        style: { text: node.label, fill: theme.ink, font: `11px ${theme.font}`, align: 'center',
          backgroundColor: theme.labelBg,
          borderColor: i === selected ? color(0) : node.highlighted ? withAlpha(nodeColor, 0.5) : theme.labelBorder,
          borderWidth: 1, borderRadius: 4, padding: [3, 6] } })
    })
    const center = projected[0]
    if (!center) return
    core?.(center.x, center.y, 57 * zoom, orbitTime, theme.colors, theme)
    coreTitle?.attr({ x: center.x, y: center.y + 70 * zoom, ignore: !showCenter,
      style: { text: spec.nodes[0]?.label ?? '元枢-AI 领域智慧大脑', align: 'center', fill: theme.ink,
        font: `600 13px ${theme.font}` } })
    if (performance.now() - geometryAt > 70) {
      geometryAt = performance.now()
      element.dispatchEvent(new CustomEvent('chart-neural-geometry', { bubbles: true, detail: {
        center, points: projected.map((point, index) => ({ ...point, key: spec.nodes[index]?.key,
          hidden: spec.nodes[index]?.hidden })).filter(point => !point.hidden),
      } }))
    }
    dirty = false
  }
  function animate(time: number): void {
    frame = requestAnimationFrame(animate)
    if (document.hidden || element.getBoundingClientRect().width === 0 || time - last < 42) return
    const delta = last ? Math.min(80, time - last) : 0
    last = time
    if (spec.motion && spec.autoRotate !== false && !drag) { yaw += delta * 0.000065; dirty = true }
    if (spec.motion) { orbitTime += delta * 0.001; dirty = true }
    if (dirty) draw()
    const edge = spec.edges.find(item => item.active && !item.hidden
      && !spec.nodes.find(node => node.key === item.source)?.hidden
      && !spec.nodes.find(node => node.key === item.target)?.hidden)
    if (!packet || !packetText || !trail) return
    const transit = neuralTransit(time - packetAt), progress = transit.progress
    packet.ignore = packetText.ignore = trail.ignore = !edge || !spec.motion || !transit.visible
    if (!edge || !spec.motion || !transit.visible) return
    const from = projected[spec.nodes.findIndex(node => node.key === edge.source)]
    const to = projected[spec.nodes.findIndex(node => node.key === edge.target)]
    if (!from || !to) return
    const point = neuralPacket(from, to, progress), tail = neuralPacket(from, to, progress - 0.18)
    trail.setShape({ x1: tail.x, y1: tail.y, x2: point.x, y2: point.y })
    trail.setStyle({ stroke: new graphic.LinearGradient(0, 0, 1, 0,
      [{ offset: 0, color: 'transparent' }, { offset: 1, color: color(0) }]), lineWidth: 2,
    shadowColor: color(0), shadowBlur: 9, lineCap: 'round' })
    packet.setShape({ cx: point.x, cy: point.y })
    packet.setStyle({ fill: color(0), shadowColor: color(0), shadowBlur: 16 })
    packetText.attr({ x: point.x + 10, y: point.y - 19, style: { text: edge.label, fill: theme.ink,
      font: `11px ${theme.font}`, backgroundColor: theme.packetBg, borderColor: theme.labelBorder,
      borderWidth: 1, borderRadius: 4, padding: [3, 6] } })
  }
  function hit(x: number, y: number): number {
    let closest = -1, distance = 18
    projected.forEach((p, i) => {
      if (spec.nodes[i]?.hidden) return
      const d = Math.hypot(p.x - x, p.y - y)
      if (d < (i === 0 ? 45 * zoom : distance)) { closest = i; distance = d } })
    return closest
  }
  const down = (event: PointerEvent): void => {
    const rect = element.getBoundingClientRect()
    drag = { x: event.clientX, y: event.clientY, index: hit(event.clientX - rect.left, event.clientY - rect.top),
      moved: false, shift: event.shiftKey }
    element.setPointerCapture(event.pointerId)
  }
  const move = (event: PointerEvent): void => {
    if (!drag) return
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y
    if (Math.abs(dx) + Math.abs(dy) > 2) drag.moved = true
    if (drag.index >= 0) {
      const key = spec.nodes[drag.index]?.key
      if (!key) return
      const old = offsets.get(key) ?? { x: 0, y: 0 }
      offsets.set(key, { x: old.x + dx, y: old.y + dy })
    } else if (drag.shift) { panX += dx; panY += dy }
    else { yaw += dx * 0.006; pitch = Math.max(-1.4, Math.min(1.4, pitch + dy * 0.006)) }
    drag.x = event.clientX; drag.y = event.clientY; dirty = true
  }
  const up = (): void => {
    if (drag && !drag.moved && drag.index >= 0) { selected = drag.index; onSelect?.(selected); dirty = true }
    drag = undefined
  }
  const wheel = (event: WheelEvent): void => {
    event.preventDefault(); zoom = Math.max(0.25, Math.min(2, zoom * (event.deltaY > 0 ? 0.94 : 1.06))); dirty = true
  }
  const key = (event: KeyboardEvent): void => {
    if (event.key === 'Home') { yaw = 0; pitch = -0.12; panX = panY = 0; zoom = 1; offsets.clear() }
    else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      const direction = event.key === 'ArrowRight' ? 1 : spec.nodes.length - 1
      do { selected = (selected + direction) % spec.nodes.length } while (spec.nodes[selected]?.hidden)
      onSelect?.(selected)
    }
    else return
    event.preventDefault(); dirty = true
  }
  const pin = (event: Event): void => {
    if (!(event instanceof CustomEvent)) return
    const detail: unknown = event.detail
    if (!detail || typeof detail !== 'object' || !('key' in detail) || typeof detail.key !== 'string' || !('pinned' in detail)) return
    const index = spec.nodes.findIndex(node => node.key === detail.key), point = projected[index]
    if (detail.pinned && point) pinned.set(detail.key, { ...point })
    else pinned.delete(detail.key)
    dirty = true
  }
  element.addEventListener('chart-neural-pin', pin)
  element.addEventListener('pointerdown', down, true); element.addEventListener('pointermove', move)
  element.addEventListener('pointerup', up); element.addEventListener('pointercancel', up)
  element.addEventListener('wheel', wheel, { passive: false }); element.addEventListener('keydown', key)
  const reset = (): void => { yaw = 0; pitch = -0.12; zoom = 1; panX = panY = 0; offsets.clear(); dirty = true }
  element.addEventListener('chart-neural-reset', reset)
  palette(); build(); draw(); frame = requestAnimationFrame(animate)
  return {
    update: (next) => {
      const changed = next.nodes.length !== spec.nodes.length || next.edges.length !== spec.edges.length
      const active = next.edges.find(edge => edge.active)
      const signature = active ? `${active.source}/${active.target}/${next.pulse ?? 0}` : ''
      if (signature !== packetKey) { packetAt = performance.now(); packetKey = signature }
      spec = next; selected = Math.max(0, spec.nodes.findIndex(node => node.selected)); if (changed) build(); dirty = true
    },
    refresh: () => { palette(); dirty = true },
    dispose: () => {
      cancelAnimationFrame(frame)
      element.removeEventListener('chart-neural-pin', pin)
      element.removeEventListener('pointerdown', down, true); element.removeEventListener('pointermove', move)
      element.removeEventListener('pointerup', up); element.removeEventListener('pointercancel', up)
      element.removeEventListener('wheel', wheel); element.removeEventListener('keydown', key)
      element.removeEventListener('chart-neural-reset', reset)
    },
  }
}
