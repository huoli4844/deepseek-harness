/** 共享协同图的顺序信息包；固定连线不变形，只沿入站与出站两段移动，不持有业务状态。 */
import { graphic, type ECharts } from 'echarts/core'
import type { ChartSpec } from './model.ts'

type Network = Extract<ChartSpec, { kind: 'agent-network' }>
// 智能调度的中继段速度为每秒完成路径的 0.62–0.87，这里取中值保持相同节奏。
const travelMs = 1000 / 0.745
const gatherMs = 1250
const cycleMs = travelMs * 2 + gatherMs + 1500

/** 一个周期严格按汇入、归集、分发和空闲排列，归集期间不显示跨越球体的光点。 */
export function agentPacketPhase(elapsed: number, index: number): {
  readonly inbound: boolean
  readonly visible: boolean
  readonly progress: number
} {
  const phase = (elapsed + index * 830) % cycleMs
  const inbound = phase < travelMs
  const outboundAt = travelMs + gatherMs
  return { inbound, visible: inbound || phase >= outboundAt && phase < outboundAt + travelMs,
    progress: inbound ? phase / travelMs : (phase - outboundAt) / travelMs }
}

/** 入站到达端口后停留归集，再从目标端口分发；更新数据不会重置动画时钟。 */
export function mountAgentPackets(instance: ECharts, element: HTMLElement, initial: Network, color: () => string): {
  readonly update: (spec: Network) => void
  readonly dispose: () => void
} {
  let spec = initial
  const started = performance.now()
  instance.setOption({ graphic: [{ id: 'agent-packets', type: 'group', silent: true,
    children: Array.from({ length: 12 }, (_, index) => [
      { id: `packet-${index}`, name: `packet-${index}`, type: 'circle', silent: true, z: 5,
        shape: { cx: 0, cy: 0, r: 0 } },
      { id: `packet-label-${index}`, name: `packet-label-${index}`, type: 'text', silent: true, z: 6,
        style: { text: '', opacity: 0 } },
    ]).flat() }] })
  const draw = (): void => {
    if (document.hidden || !element.closest('[data-brain-panel]')?.classList.contains('is-active')) return
    const elapsed = performance.now() - started
    instance.getZr().storage.getRoots().forEach((root) => { root.traverse((shape) => {
      const match = /^packet-(?:label-)?(\d+)$/.exec(shape.name)
      if (!match) return
      const index = Number(match[1]), route = spec.routes?.[index]
      const phase = agentPacketPhase(elapsed, index), inbound = phase.inbound
      if (!spec.motion || !route || !phase.visible) {
        if (shape instanceof graphic.Circle) shape.setShape({ r: 0 })
        else if (shape instanceof graphic.Text) shape.setStyle({ opacity: 0 })
        return
      }
      const from = spec.nodes.find(node => node.key === (inbound ? route.source : `port-${route.target}`))
      const to = spec.nodes.find(node => node.key === (inbound ? `port-${route.source}` : route.target))
      if (!from || !to) return
      const t = phase.progress
      const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t
      const px = 22 + x / 100 * (instance.getWidth() - 44)
      const py = instance.getHeight() - 42 - y / 100 * (instance.getHeight() - 72)
      if (shape instanceof graphic.Circle) {
        shape.setShape({ cx: px, cy: py, r: 2.7 })
        shape.setStyle({ fill: color(), opacity: 0.95, shadowBlur: 9, shadowColor: color() })
      } else if (shape instanceof graphic.Text) {
        const label = (inbound ? route.inboundLabel : route.outboundLabel)
          ?? spec.edges.find(edge => edge.source === (inbound ? route.source : route.target))?.label ?? ''
        const halfWidth = label.length * 5 + 10
        const external = inbound ? from : to
        const edgeX = 22 + external.x / 100 * (instance.getWidth() - 44)
        // 标签靠近工作卡时留在连线一侧，避免被悬浮卡片遮住内容。
        const labelX = external.x < 50 ? Math.max(px, edgeX + halfWidth) : Math.min(px, edgeX - halfWidth)
        shape.setStyle({ text: label, x: Math.max(halfWidth, Math.min(instance.getWidth() - halfWidth, labelX)),
          y: Math.max(12, py - 15), align: 'center', verticalAlign: 'bottom', fontSize: 10, fontWeight: 600,
          fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif', fill: 'rgb(234,246,255)',
          backgroundColor: 'rgba(6,14,26,0.88)', borderColor: color(), borderWidth: 1,
          borderRadius: 8, padding: [3, 7], opacity: Math.max(0, Math.min(1, t / 0.18, (1 - t) / 0.18)) })
      }
    }) })
  }
  const timer = initial.motion ? setInterval(draw, 40) : undefined
  return { update: (next) => { spec = next; draw() }, dispose: () => { if (timer) clearInterval(timer) } }
}
