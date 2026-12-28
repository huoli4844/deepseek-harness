/** 业务流程图谱 SVG 渲染：以卡片、平滑连线与水平关系标签呈现受控图谱；不读取业务数据。 */
import {
  useCallback, useEffect, useId, useMemo, useRef, useState,
  type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent,
} from 'react'
import type { ChartSpec } from './model.ts'
import {
  FLOW_CARD_HALF_HEIGHT, FLOW_CARD_HALF_WIDTH, FLOW_CARD_HEIGHT, FLOW_CARD_WIDTH,
  FLOW_LABEL_LINE_HEIGHT, layoutFlowMap, type FlowMapLabel,
} from './flow-map-layout.ts'
import { flowIconBody } from './flow-icons.ts'
import { exportFlowMapImage } from './flow-map-export.ts'
import { FLOW_MAP_STYLES } from './flow-map-styles.ts'

type FlowSpec = Extract<ChartSpec, { kind: 'business-flow' }>
type FlowNode = FlowSpec['nodes'][number]

const ICON_BOX_SIZE = 38
const ICON_BOX_INSET = 12
const ICON_GLYPH_SCALE = 22 / 24

interface PanState {
  readonly pointerId: number
  readonly startX: number
  readonly startY: number
  readonly originX: number
  readonly originY: number
  readonly scale: number
}

interface NodeDragState {
  readonly pointerId: number
  readonly key: string
  readonly startX: number
  readonly startY: number
  readonly originDx: number
  readonly originDy: number
  readonly scale: number
}

interface NodeOffset {
  readonly dx: number
  readonly dy: number
}

/** SVG 流程图谱属性；数据与回调与共享图表容器保持一致。 */
export interface FlowMapViewProps {
  readonly spec: FlowSpec
  readonly onDataClick?: ((index: number) => void) | undefined
  readonly onZoomStep?: ((direction: -1 | 1) => void) | undefined
  readonly exportRequest?: number | undefined
}

function truncate(text: string, max: number): string {
  const chars = Array.from(text)
  return chars.length > max ? `${chars.slice(0, max - 1).join('')}…` : text
}

function FlowMapLabelView({ label }: { readonly label: FlowMapLabel }) {
  const top = label.y - label.height / 2
  const lines = label.lines
  return <g>
    {label.leader !== undefined && <line className="dsh-flow-leader"
      x1={label.leader.from.x} y1={label.leader.from.y}
      x2={label.leader.to.x} y2={label.leader.to.y} />}
    <rect className={label.highlight ? 'dsh-flow-label-bg dsh-flow-label-bg-active' : 'dsh-flow-label-bg'}
      x={label.x - label.width / 2} y={top} width={label.width} height={label.height} rx={6} />
    {lines.map((line, index) => <text key={line}
      className={label.highlight ? 'dsh-flow-label-text dsh-flow-label-text-active' : 'dsh-flow-label-text'}
      x={label.x} y={label.y + (index - (lines.length - 1) / 2) * FLOW_LABEL_LINE_HEIGHT}
      textAnchor="middle" dominantBaseline="central">{line}</text>)}
  </g>
}

function FlowMapCard({ node, index, onSelect, onDragStart }: {
  readonly node: FlowNode
  readonly index: number
  readonly onSelect?: ((index: number) => void) | undefined
  readonly onDragStart?: ((event: ReactPointerEvent<SVGGElement>, key: string) => void) | undefined
}) {
  const caption = node.caption?.startsWith('• ') ? node.caption.slice(2) : node.caption
  const iconOffset = (ICON_BOX_SIZE - 24 * ICON_GLYPH_SCALE) / 2
  const select = (): void => { onSelect?.(index) }
  const handleKey = (event: ReactKeyboardEvent<SVGGElement>): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    select()
  }
  const handlePointerDown = (event: ReactPointerEvent<SVGGElement>): void => {
    onDragStart?.(event, node.key)
  }
  return <g data-flow-node={node.key} role="button" tabIndex={0} aria-label={node.label}
    className={node.selected ? 'dsh-flow-card dsh-flow-card-active' : 'dsh-flow-card'}
    transform={`translate(${node.x - FLOW_CARD_HALF_WIDTH} ${node.y - FLOW_CARD_HALF_HEIGHT})`}
    onPointerDown={handlePointerDown} onClick={select} onKeyDown={handleKey}>
    <rect className="dsh-flow-card-bg" width={FLOW_CARD_WIDTH} height={FLOW_CARD_HEIGHT} rx={10} />
    <rect className="dsh-flow-icon-bg" x={ICON_BOX_INSET} y={(FLOW_CARD_HEIGHT - ICON_BOX_SIZE) / 2}
      width={ICON_BOX_SIZE} height={ICON_BOX_SIZE} rx={8} />
    <g className="dsh-flow-icon"
      transform={`translate(${ICON_BOX_INSET + iconOffset} ${(FLOW_CARD_HEIGHT - ICON_BOX_SIZE) / 2 + iconOffset}) scale(${ICON_GLYPH_SCALE})`}
      dangerouslySetInnerHTML={{ __html: flowIconBody(node.icon) }} />
    <text className="dsh-flow-title" x={62} y={31}>{truncate(node.label, 10)}</text>
    {caption !== undefined && caption !== '' && <>
      <circle className="dsh-flow-dot" cx={65} cy={46} r={2.6} />
      <text className="dsh-flow-caption" x={74} y={51}>{truncate(caption, 12)}</text>
    </>}
  </g>
}

/**
 * 用 SVG 渲染受控业务流程图谱，支持卡片选择、平移、滚轮缩放与 PNG 导出。
 * @param props - 图谱规格与图表回调。
 * @returns 自适应父容器尺寸的 SVG 图谱。
 */
export function FlowMapView({ spec, onDataClick, onZoomStep, exportRequest }: FlowMapViewProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const panState = useRef<PanState | null>(null)
  const nodeDrag = useRef<NodeDragState | null>(null)
  const dragMoved = useRef(false)
  const suppressClick = useRef(false)
  const zoomHandler = useRef(onZoomStep)
  zoomHandler.current = onZoomStep
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const [moved, setMoved] = useState<Readonly<Record<string, NodeOffset>>>({})
  const displaySpec = useMemo<FlowSpec>(() => {
    const keys = Object.keys(moved)
    if (keys.length === 0) return spec
    return {
      ...spec,
      nodes: spec.nodes.map((node) => {
        const offset = moved[node.key]
        return offset === undefined ? node : { ...node, x: node.x + offset.dx, y: node.y + offset.dy }
      }),
    }
  }, [spec, moved])
  const layout = useMemo(() => layoutFlowMap(displaySpec), [displaySpec])
  const movedRef = useRef(moved)
  movedRef.current = moved
  const layoutRef = useRef(layout)
  layoutRef.current = layout
  const rawId = useId()
  const uid = rawId.replaceAll(/[^a-zA-Z0-9]/gu, '')
  const arrowId = `dsh-flow-arrow-${uid}`
  const arrowActiveId = `dsh-flow-arrow-active-${uid}`
  const exported = useRef(0)
  const canZoom = onZoomStep !== undefined

  useEffect(() => {
    const root = rootRef.current
    if (root === null || !canZoom) return
    let last = 0
    const handle = (event: WheelEvent): void => {
      event.preventDefault()
      if (Math.abs(event.deltaY) < 1 || Date.now() - last < 120) return
      last = Date.now()
      zoomHandler.current?.(event.deltaY < 0 ? 1 : -1)
    }
    root.addEventListener('wheel', handle, { passive: false })
    return () => { root.removeEventListener('wheel', handle) }
  }, [canZoom])

  useEffect(() => {
    const request = exportRequest ?? 0
    if (request <= exported.current) return
    exported.current = request
    const svg = svgRef.current
    const root = rootRef.current
    if (svg === null || root === null) return
    exportFlowMapImage(svg, root, spec.title, layout.width, layout.height)
  }, [exportRequest, spec.title, layout.width, layout.height])

  const gestureScale = (): number => {
    const svg = svgRef.current
    if (svg === null) return 1
    const rect = svg.getBoundingClientRect()
    return rect.width > 0 ? layout.width / rect.width : 1
  }
  const beginPan = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    const target = event.target
    if (target instanceof Element && target.closest('[data-flow-node]') !== null) return
    const root = rootRef.current
    if (root === null) return
    panState.current = {
      pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      originX: pan.x, originY: pan.y, scale: gestureScale(),
    }
    root.setPointerCapture(event.pointerId)
    setDragging(true)
  }
  const beginNodeDrag = useCallback((event: ReactPointerEvent<SVGGElement>, key: string): void => {
    if (event.button !== 0) return
    event.stopPropagation()
    const root = rootRef.current
    if (root === null) return
    const svg = svgRef.current
    const rect = svgRef.current?.getBoundingClientRect()
    const scale = rect !== undefined && rect.width > 0 && svg !== null ? layoutRef.current.width / rect.width : 1
    const offset = movedRef.current[key] ?? { dx: 0, dy: 0 }
    nodeDrag.current = {
      pointerId: event.pointerId, key, startX: event.clientX, startY: event.clientY,
      originDx: offset.dx, originDy: offset.dy, scale,
    }
    dragMoved.current = false
    root.setPointerCapture(event.pointerId)
    setDragging(true)
  }, [])
  const movePan = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = nodeDrag.current
    if (drag !== null && drag.pointerId === event.pointerId) {
      const deltaX = event.clientX - drag.startX
      const deltaY = event.clientY - drag.startY
      if (!dragMoved.current && Math.abs(deltaX) + Math.abs(deltaY) > 2) dragMoved.current = true
      if (dragMoved.current) {
        setMoved(current => ({
          ...current,
          [drag.key]: { dx: drag.originDx + deltaX * drag.scale, dy: drag.originDy + deltaY * drag.scale },
        }))
      }
      return
    }
    const state = panState.current
    if (state === null || state.pointerId !== event.pointerId) return
    setPan({
      x: state.originX + (event.clientX - state.startX) * state.scale,
      y: state.originY + (event.clientY - state.startY) * state.scale,
    })
  }
  const endPan = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = nodeDrag.current
    if (drag !== null && drag.pointerId === event.pointerId) {
      nodeDrag.current = null
      setDragging(false)
      const root = rootRef.current
      if (root !== null && root.hasPointerCapture(event.pointerId)) root.releasePointerCapture(event.pointerId)
      if (dragMoved.current) {
        suppressClick.current = true
        setTimeout(() => { suppressClick.current = false }, 0)
      }
      return
    }
    if (panState.current?.pointerId !== event.pointerId) return
    panState.current = null
    setDragging(false)
    const root = rootRef.current
    if (root !== null && root.hasPointerCapture(event.pointerId)) root.releasePointerCapture(event.pointerId)
  }
  const chooseNode = useCallback((index: number): void => {
    if (suppressClick.current) return
    onDataClick?.(index)
  }, [onDataClick])

  return <div ref={rootRef} style={{ width: '100%', height: '100%', cursor: dragging ? 'grabbing' : 'grab' }}
    onPointerDown={beginPan} onPointerMove={movePan} onPointerUp={endPan} onPointerCancel={endPan}>
    <svg ref={svgRef} className="dsh-flow-map" width={layout.width} height={layout.height}
      viewBox={`0 0 ${layout.width} ${layout.height}`} role="group" aria-label={spec.title}
      style={{ overflow: 'visible' }}>
      <style>{FLOW_MAP_STYLES}</style>
      <defs>
        <marker id={arrowId} viewBox="0 0 11 11" refX="9.5" refY="5.5" markerWidth="11" markerHeight="11"
          markerUnits="userSpaceOnUse" orient="auto">
          <path d="M0.5 0.8 L10 5.5 L0.5 10.2 Z" className="dsh-flow-arrow" />
        </marker>
        <marker id={arrowActiveId} viewBox="0 0 11 11" refX="9.5" refY="5.5" markerWidth="11" markerHeight="11"
          markerUnits="userSpaceOnUse" orient="auto">
          <path d="M0.5 0.8 L10 5.5 L0.5 10.2 Z" className="dsh-flow-arrow dsh-flow-arrow-active" />
        </marker>
      </defs>
      <g transform={`translate(${pan.x} ${pan.y})`}>
        <g>
          {layout.routes.map(route => <path key={route.key} d={route.d}
            className={route.highlight ? 'dsh-flow-edge dsh-flow-edge-active' : 'dsh-flow-edge'}
            markerEnd={`url(#${route.highlight ? arrowActiveId : arrowId})`} />)}
        </g>
        <g>
          {displaySpec.nodes.map((node, index) => <FlowMapCard key={node.key} node={node} index={index}
            onSelect={chooseNode} onDragStart={beginNodeDrag} />)}
        </g>
        <g>
          {layout.routes.map(route => route.label === undefined ? null
            : <FlowMapLabelView key={route.key} label={route.label} />)}
        </g>
      </g>
    </svg>
  </div>
}
