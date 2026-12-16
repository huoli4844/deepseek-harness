/** 企业本体三维图谱的 Canvas 绘制：按深度分层绘制关系与节点，并按需避让标签；不持有状态。 */
import type { ChartSpec } from './model.ts'
import {
  projectOntologyPoint, type GraphPoint3D, type GraphViewOrientation, type ProjectedGraphPoint,
} from './ontology-graph-3d.ts'
import { withChartColors } from './theme-colors.ts'

type OntologySpec = Extract<ChartSpec, { kind: 'ontology-graph' }>

/** 一次绘制使用的主题颜色与字体。 */
export interface OntologyGraphTheme {
  readonly font: string
  readonly surface: string
  readonly ink: string
  readonly line: string
  readonly border: string
  readonly accent: string
  readonly colors: readonly string[]
}

const CATEGORY: Readonly<Record<string, number>> = { process: 0, object: 1, state: 2 }
const TAU = Math.PI * 2
const FONT_SIZE = 11
const LABEL_HEIGHT = 17

/**
 * 读取当前元素继承的宿主主题，并解析为 Canvas 可直接使用的颜色。
 * @param element - 图谱容器元素。
 * @returns 图谱主题。
 */
export function readOntologyGraphTheme(element: HTMLElement): OntologyGraphTheme {
  const font = getComputedStyle(element).fontFamily.trim() || '"PingFang SC", sans-serif'
  return withChartColors(element, (read) => {
    const token = (name: string, fallback: string): string => read(`--dsw-alias-${name}`, fallback)
    const series = (index: number, fallback: string): string => read(`--dsw-chart-series-${index}`, fallback)
    return {
      font,
      surface: token('bg-primary', '#ffffff'),
      ink: token('label-primary', '#0f1115'),
      line: token('label-secondary', '#61666b'),
      border: token('border-l3', 'rgba(0,0,0,0.12)'),
      accent: series(3, token('state-error-primary', '#ec1313')),
      colors: [
        series(0, token('state-info-primary', '#3b82f6')),
        series(1, token('state-success-primary', '#22c55e')),
        series(2, token('state-warn-primary', '#f59e0b')),
      ],
    }
  })
}

interface LabelBox {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

function overlaps(a: LabelBox, b: LabelBox): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

function roundedRect(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  const r = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + r, y)
  context.arcTo(x + width, y, x + width, y + height, r)
  context.arcTo(x + width, y + height, x, y + height, r)
  context.arcTo(x, y + height, x, y, r)
  context.arcTo(x, y, x + width, y, r)
  context.closePath()
}

function drawEdges(
  context: CanvasRenderingContext2D, spec: OntologySpec,
  points: readonly (ProjectedGraphPoint | undefined)[], idIndex: ReadonlyMap<number, number>,
  theme: OntologyGraphTheme, focus: boolean,
): void {
  const segments: { x1: number; y1: number; x2: number; y2: number }[][] = [[], [], []]
  const active: [ProjectedGraphPoint, ProjectedGraphPoint][] = []
  for (const edge of spec.edges) {
    const from = points[idIndex.get(edge.source) ?? -1]
    const to = points[idIndex.get(edge.target) ?? -1]
    if (from === undefined || to === undefined) continue
    if (edge.active) {
      active.push([from, to])
      continue
    }
    const depth = (from.z + to.z) / 2
    const bucket = depth > 0.33 ? 2 : depth > -0.33 ? 1 : 0
    segments[bucket]?.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y })
  }
  const alphas = [0.07, 0.13, 0.2] as const
  const widths = [0.55, 0.7, 0.85] as const
  context.strokeStyle = theme.line
  context.lineCap = 'round'
  segments.forEach((items, index) => {
    if (items.length === 0) return
    context.globalAlpha = (alphas[index] ?? 0.13) * (focus ? 0.7 : 1)
    context.lineWidth = widths[index] ?? 0.7
    context.beginPath()
    for (const item of items) {
      context.moveTo(item.x1, item.y1)
      context.lineTo(item.x2, item.y2)
    }
    context.stroke()
  })
  if (active.length > 0) {
    context.globalAlpha = 0.92
    context.strokeStyle = theme.accent
    context.lineWidth = 1.8
    context.beginPath()
    for (const [from, to] of active) {
      context.moveTo(from.x, from.y)
      context.lineTo(to.x, to.y)
    }
    context.stroke()
  }
  context.globalAlpha = 1
}

interface NodeProjection {
  readonly index: number
  readonly point: ProjectedGraphPoint
  readonly radius: number
}

function drawNodes(
  context: CanvasRenderingContext2D, spec: OntologySpec,
  points: readonly (ProjectedGraphPoint | undefined)[], theme: OntologyGraphTheme,
  focus: boolean, hoverIndex: number | null,
): readonly NodeProjection[] {
  const order = points
    .map((point, index) => point === undefined ? undefined : { index, z: point.z })
    .filter((item): item is { index: number; z: number } => item !== undefined)
    .sort((left, right) => left.z - right.z)
  const drawn: NodeProjection[] = []
  for (const { index } of order) {
    const node = spec.nodes[index]
    const point = points[index]
    if (node === undefined || point === undefined) continue
    const near = Math.max(0, Math.min(1, (point.z + 1) / 2))
    const active = node.active
    const radius = Math.max(1.2, (active ? 4.8 : 2.4) * point.scale)
    drawn.push({ index, point, radius })
    context.globalAlpha = active ? 0.78 + near * 0.22 : focus ? 0.2 + near * 0.32 : 0.5 + near * 0.44
    context.fillStyle = theme.colors[CATEGORY[node.category] ?? 0] ?? theme.line
    context.beginPath()
    context.arc(point.x, point.y, radius, 0, TAU)
    context.fill()
    if (active) {
      context.globalAlpha = 1
      context.strokeStyle = theme.accent
      context.lineWidth = 1.6
      context.stroke()
    }
    if (index === hoverIndex) {
      context.globalAlpha = 1
      context.strokeStyle = theme.ink
      context.lineWidth = 1.2
      context.beginPath()
      context.arc(point.x, point.y, radius + 2.4, 0, TAU)
      context.stroke()
    }
  }
  return drawn
}

function labelText(text: string): string {
  const chars = Array.from(text)
  return chars.length > 28 ? `${chars.slice(0, 27).join('')}…` : text
}

function drawLabels(
  context: CanvasRenderingContext2D, spec: OntologySpec, drawn: readonly NodeProjection[],
  theme: OntologyGraphTheme, hoverIndex: number | null, width: number,
): void {
  const byIndex = new Map(drawn.map(item => [item.index, item]))
  const candidates: { index: number; priority: number; z: number }[] = []
  const seen = new Set<number>()
  for (const item of drawn) {
    if (spec.nodes[item.index]?.active === true || item.index === hoverIndex) {
      candidates.push({ index: item.index, priority: 0, z: item.point.z })
      seen.add(item.index)
    }
  }
  if (spec.showLabels) {
    for (const item of drawn) {
      if (seen.has(item.index)) continue
      candidates.push({ index: item.index, priority: 1, z: item.point.z })
    }
  }
  candidates.sort((left, right) => left.priority - right.priority || right.z - left.z)
  const placed: LabelBox[] = []
  context.font = `${FONT_SIZE}px ${theme.font}`
  context.textBaseline = 'middle'
  context.textAlign = 'left'
  for (const candidate of candidates) {
    const node = spec.nodes[candidate.index]
    const projected = byIndex.get(candidate.index)
    if (node === undefined || projected === undefined) continue
    const text = labelText(node.label)
    const textWidth = context.measureText(text).width
    const boxWidth = textWidth + 10
    let left = projected.point.x + projected.radius + 5
    if (left + boxWidth > width - 4) left = projected.point.x - projected.radius - 5 - boxWidth
    const top = Math.max(3, projected.point.y - LABEL_HEIGHT / 2)
    const box: LabelBox = { left, top, right: left + boxWidth, bottom: top + LABEL_HEIGHT }
    if (candidate.priority > 0 && placed.some(item => overlaps(item, box))) continue
    placed.push(box)
    context.globalAlpha = 0.94
    context.fillStyle = theme.surface
    roundedRect(context, box.left, box.top, boxWidth, LABEL_HEIGHT, 4)
    context.fill()
    context.globalAlpha = 0.8
    context.strokeStyle = theme.border
    context.lineWidth = 1
    context.stroke()
    context.globalAlpha = 1
    context.fillStyle = theme.ink
    context.fillText(text, box.left + 5, top + LABEL_HEIGHT / 2 + 0.5)
  }
}

/**
 * 按当前观察角度绘制整张三维本体图谱，并返回投影结果供交互命中测试。
 * @param context - 已应用设备像素比变换的绘图上下文。
 * @param spec - 已筛选的本体图谱规格。
 * @param layout - 归一化三维坐标。
 * @param idIndex - 节点编号到数组下标的映射。
 * @param view - 当前旋转与缩放。
 * @param width - 逻辑宽度。
 * @param height - 逻辑高度。
 * @param theme - 当前主题。
 * @param hoverIndex - 当前悬停节点下标。
 * @returns 每个节点的投影结果。
 */
export function drawOntologyGraph3D(
  context: CanvasRenderingContext2D, spec: OntologySpec,
  layout: { readonly get: (id: number) => GraphPoint3D | undefined }, idIndex: ReadonlyMap<number, number>,
  view: GraphViewOrientation, width: number, height: number,
  theme: OntologyGraphTheme, hoverIndex: number | null,
): readonly (ProjectedGraphPoint | undefined)[] {
  context.clearRect(0, 0, width, height)
  const points: (ProjectedGraphPoint | undefined)[] = []
  for (const [index, node] of spec.nodes.entries()) {
    const value = layout.get(node.id)
    points[index] = value === undefined ? undefined : projectOntologyPoint(value, view, width, height)
  }
  const focus = spec.nodes.some(node => node.active)
  drawEdges(context, spec, points, idIndex, theme, focus)
  const drawn = drawNodes(context, spec, points, theme, focus, hoverIndex)
  drawLabels(context, spec, drawn, theme, hoverIndex, width)
  context.globalAlpha = 1
  return points
}

/**
 * 在投影后的节点中查找当前指针命中的节点。
 * @param spec - 当前图谱规格。
 * @param points - 节点投影。
 * @param x - 指针在画布中的横坐标。
 * @param y - 指针在画布中的纵坐标。
 * @returns 命中的节点数组下标。
 */
export function pickOntologyGraphNode(
  spec: OntologySpec, points: readonly (ProjectedGraphPoint | undefined)[], x: number, y: number,
): number | undefined {
  let found: number | undefined
  let best = Number.POSITIVE_INFINITY
  for (const [index, point] of points.entries()) {
    if (point === undefined) continue
    const node = spec.nodes[index]
    const radius = (node?.active === true ? 5.2 : 2.6) * point.scale + 7
    const distance = (point.x - x) ** 2 + (point.y - y) ** 2
    if (distance <= radius * radius && distance < best) {
      best = distance
      found = index
    }
  }
  return found
}
