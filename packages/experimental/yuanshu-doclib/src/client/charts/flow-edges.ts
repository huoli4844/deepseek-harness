/** 按矩形卡片边界校准业务图谱连线；只处理图表图形，不依赖业务数据或网络。 */
import type { ECharts } from 'echarts/core'

interface Point { readonly x: number; readonly y: number }
interface Card extends Point { readonly halfWidth: number; readonly halfHeight: number }

function property(value: unknown, name: string): unknown {
  return value && typeof value === 'object' ? Reflect.get(value, name) : undefined
}

function invoke(value: unknown, name: string, args: readonly unknown[] = []): unknown {
  const method = property(value, name)
  if (typeof method !== 'function') return
  const result: unknown = Reflect.apply(method, value, args)
  return result
}

function pair(value: unknown): readonly [number, number] | undefined {
  if (!Array.isArray(value) || typeof value[0] !== 'number' || typeof value[1] !== 'number') return
  return [value[0], value[1]]
}

function card(value: unknown): Card | undefined {
  const graphic = invoke(value, 'getGraphicEl')
  const rect = invoke(graphic, 'getBoundingRect')
  const x = property(graphic, 'x'), y = property(graphic, 'y')
  const width = property(rect, 'width'), height = property(rect, 'height')
  if (typeof x !== 'number' || typeof y !== 'number'
    || typeof width !== 'number' || typeof height !== 'number') return
  const rawScaleX = property(graphic, 'scaleX'), rawScaleY = property(graphic, 'scaleY')
  const scaleX = typeof rawScaleX === 'number' ? rawScaleX : 1
  const scaleY = typeof rawScaleY === 'number' ? rawScaleY : 1
  return { x, y, halfWidth: Math.max(1, width * scaleX / 2),
    halfHeight: Math.max(1, height * scaleY / 2) }
}

function boundary(source: Card, toward: Point): readonly [number, number] {
  const dx = toward.x - source.x, dy = toward.y - source.y
  const distance = Math.max(Math.abs(dx) / source.halfWidth, Math.abs(dy) / source.halfHeight)
  return distance > 0 ? [source.x + dx / distance, source.y + dy / distance] : [source.x, source.y]
}

function flattenLabel(edge: unknown): boolean {
  const graphic = invoke(edge, 'getGraphicEl')
  const label = invoke(graphic, 'getTextContent')
  if (label === undefined || label === null || typeof label !== 'object') return false
  if (Object.getOwnPropertyDescriptor(label, 'rotation')?.get !== undefined) return false
  if (property(label, 'rotation') !== 0) Reflect.set(label, 'rotation', 0)
  // 固定关系标签为水平，避免 ECharts 按连线角度重写旋转并导致文字倾斜重叠。
  Object.defineProperty(label, 'rotation', {
    configurable: true, enumerable: true, get: () => 0, set: () => {},
  })
  return true
}

function alignEdge(edge: unknown): boolean {
  const changed = flattenLabel(edge)
  const source = card(property(edge, 'node1')), target = card(property(edge, 'node2'))
  const layout = invoke(edge, 'getLayout')
  if (!source || !target || !Array.isArray(layout)) return changed
  const middle = pair(layout[2])
  const from = boundary(source, middle ? { x: middle[0], y: middle[1] } : target)
  const to = boundary(target, middle ? { x: middle[0], y: middle[1] } : source)
  invoke(invoke(edge, 'getGraphicEl'), 'setLinePoints', [middle ? [from, to, middle] : [from, to]])
  return changed
}

/** 图谱连线校准与清理句柄。 */
export interface FlowEdgeAlignment {
  readonly refresh: () => void
  readonly dispose: () => void
}

/** 在首次绘制、节点拖动及图表尺寸变化后，把箭头终点贴到卡片边界。 */
export function alignFlowEdges(instance: ECharts): FlowEdgeAlignment {
  // ECharts 图谱按圆形截断边；此处读取当前图形并校准其实际矩形边界。
  const graph = invoke(invoke(invoke(instance, 'getModel'), 'getSeriesByIndex', [0]), 'getGraph')
  if (!graph) return { refresh: () => {}, dispose: () => {} }
  const edges: unknown[] = []
  invoke(graph, 'eachEdge', [(edge: unknown) => { edges.push(edge) }])
  const collect = (): void => {
    if (edges.length > 0) return
    invoke(graph, 'eachEdge', [(edge: unknown) => { edges.push(edge) }])
  }
  const refresh = (): void => {
    collect()
    edges.forEach((edge) => { alignEdge(edge) })
    instance.getZr().refresh()
  }
  const graphics: unknown[] = []
  invoke(graph, 'eachNode', [(node: unknown) => {
    const graphic = invoke(node, 'getGraphicEl')
    if (!graphic) return
    invoke(graphic, 'on', ['drag', refresh])
    graphics.push(graphic)
  }])
  let repainting = false
  const straightenAfterRender = (): void => {
    const changed = edges.reduce((found, edge) => alignEdge(edge) || found, false)
    if (changed && !repainting) {
      repainting = true
      instance.getZr().refresh()
      repainting = false
    }
  }
  invoke(instance, 'on', ['finished', refresh])
  invoke(instance, 'on', ['rendered', straightenAfterRender])
  const schedule = typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame(refresh)
    : setTimeout(refresh, 0)
  refresh()
  return { refresh, dispose: () => {
    if (typeof requestAnimationFrame === 'function') cancelAnimationFrame(schedule)
    else clearTimeout(schedule)
    invoke(instance, 'off', ['finished', refresh])
    invoke(instance, 'off', ['rendered', straightenAfterRender])
    for (const graphic of graphics) invoke(graphic, 'off', ['drag', refresh])
  } }
}
