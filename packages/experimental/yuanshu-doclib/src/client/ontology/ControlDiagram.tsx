/** 节点使用画布坐标拖动；缩放仅改变显示比例，点击仍可查看参数。 */
import { useId, useRef, useState } from 'react'
import type { Diagram, Point } from './graph-geometry.ts'
import { positionGraph } from './graph-geometry.ts'
import type { OntologyNode } from './model.ts'
import css from './ontology.module.css'

interface Drag {
  readonly id: number
  readonly origin: Point
  readonly offset: Point
  readonly scale: number
}

/** 按流程实例保存各节点位移，并根据当前位移重绘箭头。 */
export function ControlDiagram({ layout, nodes, select, selected }: {
  readonly layout: Diagram
  readonly selected: number | undefined
  readonly nodes: readonly OntologyNode[]
  readonly select: (id: number) => void
}) {
  const marker = useId().replaceAll(':', '')
  const [offsets, move] = useState<ReadonlyMap<number, Point>>(() => new Map())
  const drag = useRef<Drag | undefined>(undefined)
  const moved = useRef(false)
  const graph = positionGraph(layout, offsets)
  return <div className={css.controlGraph} style={{ width: graph.width, height: graph.height }}
    onPointerDown={(e) => {
      if (e.button !== 0 || !(e.target instanceof HTMLElement)) return
      const element = e.target.closest<HTMLElement>('[data-box]')
      if (!element) return
      const id = Number(element.dataset.box)
      moved.current = false
      drag.current = { id, origin: { x: e.clientX, y: e.clientY }, offset: offsets.get(id) ?? { x: 0, y: 0 },
        scale: e.currentTarget.getBoundingClientRect().width / graph.width }
      element.setPointerCapture(e.pointerId)
    }}
    onPointerMove={(e) => {
      const active = drag.current
      if (!active) return
      const dx = e.clientX - active.origin.x
      const dy = e.clientY - active.origin.y
      if (!moved.current && Math.hypot(dx, dy) < 4) return
      const b = layout.boxes[active.id]
      if (!b) return
      moved.current = true
      const x = Math.max((b.width ?? 180) / 2 - b.x, active.offset.x + dx / active.scale)
      const y = Math.max(-b.y, active.offset.y + dy / active.scale)
      move(prev => new Map(prev).set(active.id, { x, y }))
    }}
    onLostPointerCapture={() => { drag.current = undefined }}>
    <svg aria-hidden="true" width={graph.width} height={graph.height}>
      <defs><marker id={marker} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="7" markerHeight="7" orient="auto">
        <path d="M0 0L8 4L0 8Z" fill="currentColor" /></marker></defs>
      {graph.paths.map((d, i) => <path key={i} d={d} fill="none" stroke="currentColor" markerEnd={`url(#${marker})`}
        strokeDasharray={layout.dashed?.includes(i) ? '5 4' : undefined} />)}
      {graph.captions.map((c, i) => c.text && <text key={i} x={c.x} y={c.y} textAnchor="middle" className={css.edgeLabel}>{c.text}</text>)}
    </svg>
    {graph.boxes.map((b, i) => {
      const width = b.width ?? 180
      const style = { left: b.x - width / 2, top: b.y, width, height: b.height ?? 60 }
      const target = b.target
      const props = { style, title: b.text, className: css.flowBox, 'data-box': i, 'data-kind': b.kind }
      return target === undefined
        ? <span key={i} {...props}>{b.kind === 'end' ? '' : b.text}</span>
        : <button key={i} {...props} aria-pressed={selected === target}
          onClick={(e) => { if (!moved.current || e.detail === 0) select(target) }}>
          {b.kind === 'classCard' && <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18"><path d="M14 5a6 6 0 1 0 0 8" fill="none" stroke="currentColor" strokeWidth="2" /></svg>}{b.text}{b.kind !== 'classCard' && Boolean(nodes[target]?.children.length) && ' ＋'}</button>
    })}
  </div>
}
