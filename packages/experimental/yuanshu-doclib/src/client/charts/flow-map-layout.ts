/** 业务流程图谱 SVG 布局：计算画布尺寸、连线路径与关系标签位置；纯函数，不依赖 React 或 DOM。 */
import type { ChartSpec } from './model.ts'

/** 图谱卡片宽度（逻辑像素）。 */
export const FLOW_CARD_WIDTH = 244
/** 图谱卡片高度（逻辑像素）。 */
export const FLOW_CARD_HEIGHT = 64
/** 图谱卡片半宽。 */
export const FLOW_CARD_HALF_WIDTH = FLOW_CARD_WIDTH / 2
/** 图谱卡片半高。 */
export const FLOW_CARD_HALF_HEIGHT = FLOW_CARD_HEIGHT / 2
/** 图谱画布右侧与底部留白。 */
export const FLOW_MAP_PADDING = 36
/** 关系标签每行文字高度（逻辑像素）。 */
export const FLOW_LABEL_LINE_HEIGHT = 16

type FlowSpec = Extract<ChartSpec, { kind: 'business-flow' }>
type FlowNode = FlowSpec['nodes'][number]
type FlowEdge = FlowSpec['edges'][number]

interface Box {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

/** 二维点坐标。 */
export interface FlowMapPoint {
  readonly x: number
  readonly y: number
}

/** 关系标签的中心、尺寸与换行文本。 */
export interface FlowMapLabel {
  readonly key: string
  readonly lines: readonly string[]
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly highlight: boolean
  readonly leader?: { readonly from: FlowMapPoint; readonly to: FlowMapPoint }
}

/** 单条关系的 SVG 路径与可选标签。 */
export interface FlowMapRoute {
  readonly key: string
  readonly d: string
  readonly highlight: boolean
  readonly label?: FlowMapLabel
}

/** 可直接渲染的流程图谱布局。 */
export interface FlowMapLayout {
  readonly width: number
  readonly height: number
  readonly routes: readonly FlowMapRoute[]
}

interface NodeEntry {
  readonly node: FlowNode
  readonly index: number
  readonly box: Box
}

interface Cubic {
  readonly p0: FlowMapPoint
  readonly c1: FlowMapPoint
  readonly c2: FlowMapPoint
  readonly p3: FlowMapPoint
}

interface Trunk {
  /** 竖直干线为 true，水平干线为 false。 */
  readonly vertical: boolean
  /** 竖直干线的横坐标或水平干线的纵坐标。 */
  readonly fixed: number
  /** 干线起点坐标。 */
  readonly start: number
  /** 干线终点坐标。 */
  readonly end: number
}

type RouteShape =
  | { readonly kind: 'line'; readonly from: FlowMapPoint; readonly to: FlowMapPoint }
  | { readonly kind: 'cubic'; readonly cubic: Cubic }
  | { readonly kind: 'ortho'; readonly path: string; readonly trunk: Trunk }

interface LabelSize {
  readonly lines: readonly string[]
  readonly width: number
  readonly height: number
}

const TRUNK_GAP = 46
const CORNER_RADIUS = 10
const VERTICAL_RATIO = 0.42
const LABEL_FONT_SIZE = 12
const LABEL_PADDING_X = 6
const LABEL_PADDING_Y = 2
const LABEL_MAX_TEXT_WIDTH = 96
const NODE_EXCLUDE_MARGIN = 4
const LABEL_EXCLUDE_MARGIN = 4

function round(value: number): number {
  return Math.round(value * 100) / 100
}

function point(x: number, y: number): FlowMapPoint {
  return { x, y }
}

function nodeBox(node: FlowNode): Box {
  return {
    left: node.x - FLOW_CARD_HALF_WIDTH,
    top: node.y - FLOW_CARD_HALF_HEIGHT,
    right: node.x + FLOW_CARD_HALF_WIDTH,
    bottom: node.y + FLOW_CARD_HALF_HEIGHT,
  }
}

function expand(box: Box, margin: number): Box {
  return {
    left: box.left - margin,
    top: box.top - margin,
    right: box.right + margin,
    bottom: box.bottom + margin,
  }
}

function contains(box: Box, value: FlowMapPoint): boolean {
  return value.x > box.left && value.x < box.right && value.y > box.top && value.y < box.bottom
}

function labelBox(label: FlowMapLabel, margin: number): Box {
  return expand({
    left: label.x - label.width / 2,
    top: label.y - label.height / 2,
    right: label.x + label.width / 2,
    bottom: label.y + label.height / 2,
  }, margin)
}

function cubicPoint(cubic: Cubic, t: number): FlowMapPoint {
  const rest = 1 - t
  const a = rest * rest * rest
  const b = 3 * rest * rest * t
  const c = 3 * rest * t * t
  const d = t * t * t
  return point(
    a * cubic.p0.x + b * cubic.c1.x + c * cubic.c2.x + d * cubic.p3.x,
    a * cubic.p0.y + b * cubic.c1.y + c * cubic.c2.y + d * cubic.p3.y,
  )
}

function cubicPath(cubic: Cubic): string {
  return `M${round(cubic.p0.x)} ${round(cubic.p0.y)} C${round(cubic.c1.x)} ${round(cubic.c1.y)} `
    + `${round(cubic.c2.x)} ${round(cubic.c2.y)} ${round(cubic.p3.x)} ${round(cubic.p3.y)}`
}

function roundedPath(points: readonly FlowMapPoint[], radius: number): string {
  const clean: FlowMapPoint[] = []
  for (const item of points) {
    const last = clean[clean.length - 1]
    if (last === undefined || Math.hypot(item.x - last.x, item.y - last.y) > 0.5) clean.push(item)
  }
  const first = clean[0]
  if (first === undefined) return ''
  let path = `M${round(first.x)} ${round(first.y)}`
  for (let index = 1; index < clean.length - 1; index += 1) {
    const prev = clean[index - 1]
    const current = clean[index]
    const next = clean[index + 1]
    if (prev === undefined || current === undefined || next === undefined) continue
    const inLength = Math.hypot(current.x - prev.x, current.y - prev.y)
    const outLength = Math.hypot(next.x - current.x, next.y - current.y)
    const r = Math.min(radius, inLength / 2, outLength / 2)
    const inX = current.x - (current.x - prev.x) / inLength * r
    const inY = current.y - (current.y - prev.y) / inLength * r
    const outX = current.x + (next.x - current.x) / outLength * r
    const outY = current.y + (next.y - current.y) / outLength * r
    path += ` L${round(inX)} ${round(inY)} Q${round(current.x)} ${round(current.y)} ${round(outX)} ${round(outY)}`
  }
  const last = clean[clean.length - 1]
  if (last !== undefined) path += ` L${round(last.x)} ${round(last.y)}`
  return path
}

function shapePoint(shape: RouteShape, t: number): FlowMapPoint {
  if (shape.kind === 'line') {
    return point(shape.from.x + (shape.to.x - shape.from.x) * t, shape.from.y + (shape.to.y - shape.from.y) * t)
  }
  if (shape.kind === 'cubic') return cubicPoint(shape.cubic, t)
  const trunk = shape.trunk
  const value = trunk.start + (trunk.end - trunk.start) * t
  return trunk.vertical ? point(trunk.fixed, value) : point(value, trunk.fixed)
}

function shapePath(shape: RouteShape): string {
  if (shape.kind === 'line') {
    return `M${round(shape.from.x)} ${round(shape.from.y)} L${round(shape.to.x)} ${round(shape.to.y)}`
  }
  if (shape.kind === 'cubic') return cubicPath(shape.cubic)
  return shape.path
}

function cubicBlocked(cubic: Cubic, obstacles: readonly Box[]): boolean {
  for (let step = 1; step < 24; step += 1) {
    const value = cubicPoint(cubic, step / 24)
    if (obstacles.some(box => contains(box, value))) return true
  }
  return false
}

function segmentBlocked(from: FlowMapPoint, to: FlowMapPoint, obstacles: readonly Box[]): boolean {
  for (let step = 1; step < 20; step += 1) {
    const value = point(from.x + (to.x - from.x) * step / 20, from.y + (to.y - from.y) * step / 20)
    if (obstacles.some(box => contains(box, value))) return true
  }
  return false
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value))
}

function cubicBetween(source: FlowNode, target: FlowNode, vertical: boolean, k: number): Cubic {
  const signX = target.x >= source.x ? 1 : -1
  const signY = target.y >= source.y ? 1 : -1
  const p0 = vertical
    ? point(source.x, source.y + signY * FLOW_CARD_HALF_HEIGHT)
    : point(source.x + signX * FLOW_CARD_HALF_WIDTH, source.y)
  const p3 = vertical
    ? point(target.x, target.y - signY * FLOW_CARD_HALF_HEIGHT)
    : point(target.x - signX * FLOW_CARD_HALF_WIDTH, target.y)
  return {
    p0,
    c1: vertical ? point(p0.x, p0.y + signY * k) : point(p0.x + signX * k, p0.y),
    c2: vertical ? point(p3.x, p3.y - signY * k) : point(p3.x - signX * k, p3.y),
    p3,
  }
}

function curveShape(source: FlowNode, target: FlowNode, vertical: boolean, obstacles: readonly Box[]): RouteShape | undefined {
  const dx = Math.abs(target.x - source.x)
  const dy = Math.abs(target.y - source.y)
  const base = clamp(0.5 * Math.min(dx, dy), 36, 140)
  const offsets = [...new Set([base, base * 1.6, base * 2.2, 220, 280])]
  for (const k of offsets) {
    const cubic = cubicBetween(source, target, vertical, k)
    if (!cubicBlocked(cubic, obstacles)) return { kind: 'cubic', cubic }
  }
  return undefined
}

function corridorShape(source: FlowNode, target: FlowNode, vertical: boolean): RouteShape {
  if (vertical) {
    const fixed = (source.x + target.x) / 2
    const sourceSide = fixed >= source.x ? 1 : -1
    const targetSide = fixed >= target.x ? 1 : -1
    const from = point(source.x + sourceSide * FLOW_CARD_HALF_WIDTH, source.y)
    const to = point(target.x + targetSide * FLOW_CARD_HALF_WIDTH, target.y)
    const points = [from, point(fixed, source.y), point(fixed, target.y), to]
    return {
      kind: 'ortho',
      path: roundedPath(points, CORNER_RADIUS),
      trunk: { vertical: true, fixed, start: Math.min(source.y, target.y), end: Math.max(source.y, target.y) },
    }
  }
  const fixed = (source.y + target.y) / 2
  const sourceSide = fixed >= source.y ? 1 : -1
  const targetSide = fixed >= target.y ? 1 : -1
  const from = point(source.x, source.y + sourceSide * FLOW_CARD_HALF_HEIGHT)
  const to = point(target.x, target.y + targetSide * FLOW_CARD_HALF_HEIGHT)
  const points = [from, point(source.x, fixed), point(target.x, fixed), to]
  return {
    kind: 'ortho',
    path: roundedPath(points, CORNER_RADIUS),
    trunk: { vertical: false, fixed, start: Math.min(source.x, target.x), end: Math.max(source.x, target.x) },
  }
}

function alignedShape(
  source: FlowNode, target: FlowNode, vertical: boolean, obstacles: readonly Box[], center: number,
): RouteShape {
  const sign = vertical
    ? (target.y >= source.y ? 1 : -1)
    : (target.x >= source.x ? 1 : -1)
  const from = vertical
    ? point(source.x, source.y + sign * FLOW_CARD_HALF_HEIGHT)
    : point(source.x + sign * FLOW_CARD_HALF_WIDTH, source.y)
  const to = vertical
    ? point(target.x, target.y - sign * FLOW_CARD_HALF_HEIGHT)
    : point(target.x - sign * FLOW_CARD_HALF_WIDTH, target.y)
  if (!segmentBlocked(from, to, obstacles)) return { kind: 'line', from, to }
  if (vertical) {
    const side = source.x < center ? -1 : 1
    const fixed = side < 0
      ? Math.min(source.x, target.x) - FLOW_CARD_HALF_WIDTH - TRUNK_GAP
      : Math.max(source.x, target.x) + FLOW_CARD_HALF_WIDTH + TRUNK_GAP
    const start = point(source.x + side * FLOW_CARD_HALF_WIDTH, source.y)
    const end = point(target.x + side * FLOW_CARD_HALF_WIDTH, target.y)
    const points = [start, point(fixed, source.y), point(fixed, target.y), end]
    return {
      kind: 'ortho',
      path: roundedPath(points, CORNER_RADIUS),
      trunk: { vertical: true, fixed, start: Math.min(source.y, target.y), end: Math.max(source.y, target.y) },
    }
  }
  const side = source.y < center ? -1 : 1
  const fixed = side < 0
    ? Math.min(source.y, target.y) - FLOW_CARD_HALF_HEIGHT - TRUNK_GAP
    : Math.max(source.y, target.y) + FLOW_CARD_HALF_HEIGHT + TRUNK_GAP
  const start = point(source.x, source.y + side * FLOW_CARD_HALF_HEIGHT)
  const end = point(target.x, target.y + side * FLOW_CARD_HALF_HEIGHT)
  const points = [start, point(source.x, fixed), point(target.x, fixed), end]
  return {
    kind: 'ortho',
    path: roundedPath(points, CORNER_RADIUS),
    trunk: { vertical: false, fixed, start: Math.min(source.x, target.x), end: Math.max(source.x, target.x) },
  }
}

function routeShape(
  source: NodeEntry, target: NodeEntry, obstacles: readonly Box[], centerX: number, centerY: number,
): RouteShape {
  const s = source.node
  const t = target.node
  const dx = t.x - s.x
  const dy = t.y - s.y
  if (Math.abs(dx) <= 4) {
    if (Math.abs(dy) <= FLOW_CARD_HEIGHT) return alignedShape(s, t, true, [], centerX)
    return alignedShape(s, t, true, obstacles, centerX)
  }
  if (Math.abs(dy) <= 4) {
    if (Math.abs(dx) <= FLOW_CARD_WIDTH) return alignedShape(s, t, false, [], centerY)
    return alignedShape(s, t, false, obstacles, centerY)
  }
  const vertical = Math.abs(dy) / Math.abs(dx) > VERTICAL_RATIO
  const primary = curveShape(s, t, vertical, obstacles) ?? curveShape(s, t, !vertical, obstacles)
  return primary ?? corridorShape(s, t, vertical)
}

function charWidth(char: string): number {
  return /[\u0000-\u00ff]/u.test(char) ? LABEL_FONT_SIZE * 0.55 : LABEL_FONT_SIZE
}

function wrapLabel(text: string): readonly string[] {
  const lines: string[] = []
  let line = ''
  let width = 0
  for (const char of text) {
    const next = charWidth(char)
    if (line !== '' && width + next > LABEL_MAX_TEXT_WIDTH) {
      lines.push(line.trim())
      line = ''
      width = 0
    }
    if (line === '' && char === ' ') continue
    line += char
    width += next
  }
  const tail = line.trim()
  if (tail !== '') lines.push(tail)
  return lines.length > 0 ? lines : [text]
}

function measureLabel(text: string): LabelSize {
  const lines = wrapLabel(text)
  const widest = Math.max(...lines.map(line => Array.from(line).reduce((sum, char) => sum + charWidth(char), 0)))
  return {
    lines,
    width: Math.ceil(widest + LABEL_PADDING_X * 2),
    height: lines.length * FLOW_LABEL_LINE_HEIGHT + LABEL_PADDING_Y * 2,
  }
}

function makeLabel(
  edge: FlowEdge, size: LabelSize, x: number, y: number, leader?: { readonly from: FlowMapPoint; readonly to: FlowMapPoint },
): FlowMapLabel {
  return {
    key: edge.key,
    lines: size.lines,
    x,
    y,
    width: size.width,
    height: size.height,
    highlight: edge.highlight === true,
    ...(leader === undefined ? {} : { leader }),
  }
}

function overlapArea(left: Box, right: Box): number {
  const width = Math.min(left.right, right.right) - Math.max(left.left, right.left)
  const height = Math.min(left.bottom, right.bottom) - Math.max(left.top, right.top)
  return width > 0 && height > 0 ? width * height : 0
}

function collisionScore(
  x: number, y: number, width: number, height: number, obstacles: readonly Box[], placed: readonly FlowMapLabel[],
): number {
  const candidate: Box = { left: x - width / 2, top: y - height / 2, right: x + width / 2, bottom: y + height / 2 }
  let score = 0
  for (const obstacle of obstacles) score += overlapArea(candidate, obstacle)
  for (const label of placed) score += overlapArea(candidate, labelBox(label, LABEL_EXCLUDE_MARGIN)) * 2
  return score
}

interface LabelCandidate {
  readonly x: number
  readonly y: number
  readonly leader?: { readonly from: FlowMapPoint; readonly to: FlowMapPoint }
}

function pickLabel(
  edge: FlowEdge, size: LabelSize, candidates: readonly LabelCandidate[], obstacles: readonly Box[], placed: readonly FlowMapLabel[],
): FlowMapLabel {
  let best: LabelCandidate | undefined
  let bestScore = Infinity
  for (const candidate of candidates) {
    const score = collisionScore(candidate.x, candidate.y, size.width, size.height, obstacles, placed)
    if (score === 0) return makeLabel(edge, size, candidate.x, candidate.y, candidate.leader)
    if (score < bestScore) { best = candidate; bestScore = score }
  }
  const chosen = best ?? candidates[0] ?? { x: 0, y: 0 }
  return makeLabel(edge, size, chosen.x, chosen.y, chosen.leader)
}

function placeAlongCurve(
  edge: FlowEdge, shape: RouteShape, size: LabelSize, obstacles: readonly Box[], placed: readonly FlowMapLabel[],
): FlowMapLabel {
  const candidates: LabelCandidate[] = []
  for (const t of [0.5, 0.38, 0.62, 0.28, 0.72, 0.18, 0.82, 0.1, 0.9]) {
    const anchor = shapePoint(shape, t)
    candidates.push({ x: anchor.x, y: anchor.y })
    for (const gap of [8, 24]) {
      for (const sign of [-1, 1]) {
        const y = anchor.y + sign * (size.height / 2 + gap)
        candidates.push({
          x: anchor.x, y,
          leader: { from: point(anchor.x, sign < 0 ? y + size.height / 2 : y - size.height / 2), to: anchor },
        })
      }
    }
  }
  return pickLabel(edge, size, candidates, obstacles, placed)
}

function placeAlongTrunk(
  edge: FlowEdge, trunk: Trunk, size: LabelSize, obstacles: readonly Box[], placed: readonly FlowMapLabel[],
): FlowMapLabel {
  const middle = (trunk.start + trunk.end) / 2
  const minimum = Math.min(trunk.start, trunk.end) + (trunk.vertical ? size.height : size.width) / 2
  const maximum = Math.max(trunk.start, trunk.end) - (trunk.vertical ? size.height : size.width) / 2
  const candidates: LabelCandidate[] = []
  for (const offset of [0, -24, 24, -48, 48, -72, 72, -96, 96, -120, 120, -144, 144]) {
    const value = clamp(middle + offset, minimum, minimum <= maximum ? maximum : minimum)
    const x = trunk.vertical ? trunk.fixed : value
    const y = trunk.vertical ? value : trunk.fixed
    candidates.push({ x, y })
    const anchor = point(x, y)
    if (trunk.vertical) {
      for (const sign of [-1, 1]) {
        const shifted = x + sign * (size.width / 2 + 10)
        candidates.push({
          x: shifted, y,
          leader: { from: point(sign < 0 ? shifted + size.width / 2 : shifted - size.width / 2, y), to: anchor },
        })
      }
    } else {
      for (const sign of [-1, 1]) {
        const shifted = y + sign * (size.height / 2 + 8)
        candidates.push({
          x, y: shifted,
          leader: { from: point(x, sign < 0 ? shifted + size.height / 2 : shifted - size.height / 2), to: anchor },
        })
      }
    }
  }
  return pickLabel(edge, size, candidates, obstacles, placed)
}

/**
 * 把受控业务流程图谱转换为 SVG 布局，自动避让卡片并生成标签位置。
 * @param spec - 已校验的 `business-flow` 规格。
 * @returns 画布尺寸、连线路径与标签。
 */
export function layoutFlowMap(spec: FlowSpec): FlowMapLayout {
  const entries = new Map(spec.nodes.map((node, index) => [node.key, { node, index, box: nodeBox(node) }]))
  const allBoxes = spec.nodes.map(nodeBox)
  const xs = spec.nodes.map(node => node.x)
  const ys = spec.nodes.map(node => node.y)
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2
  const placed: FlowMapLabel[] = []
  const routes: FlowMapRoute[] = []
  for (const edge of spec.edges) {
    const source = entries.get(edge.source)
    const target = entries.get(edge.target)
    if (source === undefined || target === undefined) continue
    const obstacles = allBoxes
      .filter((_, index) => index !== source.index && index !== target.index)
      .map(box => expand(box, NODE_EXCLUDE_MARGIN))
    const shape = routeShape(source, target, obstacles, centerX, centerY)
    const text = edge.label?.trim() ?? ''
    let label: FlowMapLabel | undefined
    if (edge.showLabel !== false && text !== '') {
      const size = measureLabel(text)
      const labelObstacles = allBoxes.map(box => expand(box, NODE_EXCLUDE_MARGIN))
      label = shape.kind === 'ortho'
        ? placeAlongTrunk(edge, shape.trunk, size, labelObstacles, placed)
        : placeAlongCurve(edge, shape, size, labelObstacles, placed)
      placed.push(label)
    }
    routes.push({
      key: edge.key,
      d: shapePath(shape),
      highlight: edge.highlight === true,
      ...(label === undefined ? {} : { label }),
    })
  }
  const maxX = Math.max(...spec.nodes.map(node => node.x + FLOW_CARD_HALF_WIDTH))
  const maxY = Math.max(...spec.nodes.map(node => node.y + FLOW_CARD_HALF_HEIGHT))
  return {
    width: Math.max(1, Math.ceil(maxX + FLOW_MAP_PADDING)),
    height: Math.max(1, Math.ceil(maxY + FLOW_MAP_PADDING)),
    routes,
  }
}
