/** 企业本体图谱三维视图：球形空间持续旋转，支持拖动旋转、节点拖动、滚轮缩放与节点选择。 */
import { useEffect, useMemo, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import type { ChartSpec } from './model.ts'
import {
  layoutOntologyGraph3D, unprojectScreenDelta,
  type GraphPoint3D, type GraphViewOrientation, type ProjectedGraphPoint,
} from './ontology-graph-3d.ts'
import {
  drawOntologyGraph3D, pickOntologyGraphNode, readOntologyGraphTheme, type OntologyGraphTheme,
} from './ontology-graph-3d-draw.ts'
import { observeChartTheme } from './theme-observer.ts'
import css from './ontology-graph-3d.module.css'

type OntologySpec = Extract<ChartSpec, { kind: 'ontology-graph' }>

type DragState =
  | {
    readonly kind: 'rotate'
    readonly pointerId: number
    lastX: number
    lastY: number
  }
  | {
    readonly kind: 'node'
    readonly pointerId: number
    readonly index: number
    readonly nodeId: number
    readonly startX: number
    readonly startY: number
    readonly depth: number
    moved: boolean
    lastX: number
    lastY: number
  }

const SPIN_RAD_PER_MS = 0.00018

const DEFAULT_HINT = '拖动旋转 · 拖动节点 · 滚轮缩放'
const DEFAULT_HINT_TITLE = '拖动旋转图谱，拖动节点调整位置，滚轮缩放，点击节点查看详情'

/** 企业本体三维图谱属性；回调与共享图表容器保持一致。 */
export interface OntologyGraph3DViewProps {
  readonly spec: OntologySpec
  readonly onDataClick?: ((index: number) => void) | undefined
  readonly onZoomStep?: ((direction: -1 | 1) => void) | undefined
  /** 图谱底部操作提示，缺省中文。 */
  readonly hint?: string | undefined
  /** 图谱悬停完整操作说明，缺省中文。 */
  readonly hintTitle?: string | undefined
}

/**
 * 在球形空间内以三维投影展示企业本体图谱，自动旋转并允许拖动旋转与拖动节点。
 * @param props - 图谱规格与图表回调。
 * @returns 填满容器的可交互三维图谱。
 */
export function OntologyGraph3DView({
  spec, onDataClick, onZoomStep, hint = DEFAULT_HINT, hintTitle = DEFAULT_HINT_TITLE,
}: OntologyGraph3DViewProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const layout = useMemo(() => layoutOntologyGraph3D(spec.nodes), [spec.nodes])
  const idIndex = useMemo(() => new Map(spec.nodes.map((node, index) => [node.id, index])), [spec.nodes])
  const overrides = useRef(new Map<number, GraphPoint3D>())
  const positions = useMemo(() => ({
    get: (id: number): GraphPoint3D | undefined => overrides.current.get(id) ?? layout.get(id),
  }), [layout])
  const camera = useRef<GraphViewOrientation>({ yaw: 0.6, pitch: -0.22, zoom: spec.zoom })
  const drag = useRef<DragState | null>(null)
  const hover = useRef<number | null>(null)
  const size = useRef({ width: 0, height: 0 })
  const theme = useRef<OntologyGraphTheme | null>(null)
  const projected = useRef<readonly (ProjectedGraphPoint | undefined)[]>([])
  const drawRef = useRef<() => void>(() => {})
  const zoomRef = useRef(onZoomStep)
  zoomRef.current = onZoomStep
  const autoRotateRef = useRef(spec.autoRotate !== false)
  autoRotateRef.current = spec.autoRotate !== false
  camera.current = { ...camera.current, zoom: spec.zoom }

  const draw = (): void => {
    const canvas = canvasRef.current
    const currentTheme = theme.current
    if (canvas === null || currentTheme === null) return
    const { width, height } = size.current
    if (width <= 0 || height <= 0) return
    const ratio = window.devicePixelRatio || 1
    const pixelWidth = Math.round(width * ratio)
    const pixelHeight = Math.round(height * ratio)
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth
      canvas.height = pixelHeight
    }
    const context = canvas.getContext('2d')
    if (context === null) return
    context.setTransform(ratio, 0, 0, ratio, 0, 0)
    projected.current = drawOntologyGraph3D(
      context, spec, positions, idIndex, camera.current, width, height, currentTheme, hover.current,
    )
  }
  drawRef.current = draw

  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    if (root === null || canvas === null) return
    theme.current = readOntologyGraphTheme(root)
    const measure = (): void => {
      const rect = root.getBoundingClientRect()
      size.current = { width: Math.max(1, Math.round(rect.width)), height: Math.max(1, Math.round(rect.height)) }
      drawRef.current()
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root)
    const releaseTheme = observeChartTheme(root, () => {
      theme.current = readOntologyGraphTheme(root)
      drawRef.current()
    })
    let frame = 0
    let last = performance.now()
    const tick = (now: number): void => {
      const delta = Math.min(64, Math.max(0, now - last))
      last = now
      if (drag.current === null && autoRotateRef.current) {
        camera.current = { ...camera.current, yaw: camera.current.yaw + delta * SPIN_RAD_PER_MS }
        drawRef.current()
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      observer.disconnect()
      releaseTheme()
      cancelAnimationFrame(frame)
    }
  }, [])

  useEffect(() => { drawRef.current() })

  useEffect(() => {
    const root = rootRef.current
    if (root === null || zoomRef.current === undefined) return
    let last = 0
    const handle = (event: WheelEvent): void => {
      event.preventDefault()
      if (Math.abs(event.deltaY) < 1 || Date.now() - last < 120) return
      last = Date.now()
      zoomRef.current?.(event.deltaY < 0 ? 1 : -1)
    }
    root.addEventListener('wheel', handle, { passive: false })
    return () => { root.removeEventListener('wheel', handle) }
  }, [onZoomStep === undefined])

  const localPoint = (event: ReactPointerEvent<HTMLDivElement>): { x: number; y: number } => {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }
  const begin = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    const local = localPoint(event)
    const hit = pickOntologyGraphNode(spec, projected.current, local.x, local.y)
    const node = hit === undefined ? undefined : spec.nodes[hit]
    const point = hit === undefined ? undefined : projected.current[hit]
    drag.current = hit !== undefined && node !== undefined && point !== undefined
      ? {
        kind: 'node', pointerId: event.pointerId, index: hit, nodeId: node.id,
        startX: event.clientX, startY: event.clientY,
        depth: point.z, moved: false, lastX: event.clientX, lastY: event.clientY,
      }
      : { kind: 'rotate', pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY }
    if (hit !== undefined) hover.current = hit
    event.currentTarget.setPointerCapture(event.pointerId)
    event.currentTarget.style.cursor = 'grabbing'
    drawRef.current()
  }
  const move = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const current = drag.current
    if (current !== null && current.pointerId === event.pointerId) {
      const dx = event.clientX - current.lastX
      const dy = event.clientY - current.lastY
      current.lastX = event.clientX
      current.lastY = event.clientY
      if (current.kind === 'rotate') {
        camera.current = {
          yaw: camera.current.yaw + dx * 0.0075,
          pitch: Math.max(-1.35, Math.min(1.35, camera.current.pitch + dy * 0.006)),
          zoom: camera.current.zoom,
        }
        drawRef.current()
        return
      }
      if (!current.moved && Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > 3) {
        current.moved = true
      }
      if (!current.moved) return
      const base = positions.get(current.nodeId)
      if (base === undefined) return
      const delta = unprojectScreenDelta(dx, dy, current.depth, camera.current, size.current.width, size.current.height)
      const next = { x: base.x + delta.x, y: base.y + delta.y, z: base.z + delta.z }
      const length = Math.hypot(next.x, next.y, next.z)
      const scale = length > 1.08 ? 1.08 / length : 1
      overrides.current.set(current.nodeId, { x: next.x * scale, y: next.y * scale, z: next.z * scale })
      drawRef.current()
      return
    }
    const local = localPoint(event)
    const hit = pickOntologyGraphNode(spec, projected.current, local.x, local.y) ?? null
    if (hit !== hover.current) {
      hover.current = hit
      event.currentTarget.style.cursor = hit === null ? 'grab' : 'pointer'
    }
  }
  const end = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const current = drag.current
    if (current === null || current.pointerId !== event.pointerId) return
    drag.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    const local = localPoint(event)
    const hit = pickOntologyGraphNode(spec, projected.current, local.x, local.y) ?? null
    hover.current = hit
    event.currentTarget.style.cursor = hit === null ? 'grab' : 'pointer'
    drawRef.current()
    if (current.kind === 'node' && !current.moved) onDataClick?.(current.index)
  }
  const leave = (): void => {
    if (drag.current !== null || hover.current === null) return
    hover.current = null
    drawRef.current()
  }

  return <div ref={rootRef} className={css.root} title={hintTitle}
    onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerLeave={leave}>
    <canvas ref={canvasRef} className={css.canvas} role="img" aria-label={spec.title} />
    <span className={css.hint} aria-hidden="true">{hint}</span>
  </div>
}
