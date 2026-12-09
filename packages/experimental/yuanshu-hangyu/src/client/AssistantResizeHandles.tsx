/** 问答窗口八向缩放交互；只调整局部窗口几何，不挂载或重建会话。 */
import { useRef } from 'react'
import type { PointerEvent } from 'react'
import { resizeAssistant } from './assistant-model.ts'
import type { AssistantBounds, AssistantResizeEdge } from './assistant-model.ts'
import css from './hangyu-assistant.module.css'

const edges: readonly AssistantResizeEdge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']
const labels: Record<AssistantResizeEdge, string> = { n: '上边缘', s: '下边缘', e: '右边缘', w: '左边缘',
  ne: '右上角', nw: '左上角', se: '右下角', sw: '左下角' }

/** 拖动边框或使用方向键改变尺寸，捕获指针以跨越 iframe 仍能继续拖动。 */
export function AssistantResizeHandles({ bounds, onResize }: {
  readonly bounds: AssistantBounds
  readonly onResize: (bounds: AssistantBounds) => void
}) {
  const gesture = useRef<{ id: number; x: number; y: number; edge: AssistantResizeEdge; start: AssistantBounds } | null>(null)
  function begin(event: PointerEvent<HTMLDivElement>, edge: AssistantResizeEdge) {
    if (event.button !== 0) return
    event.preventDefault(); event.stopPropagation()
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, edge, start: bounds }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (active?.id !== event.pointerId) return
    onResize(resizeAssistant(active.start, active.edge, event.clientX - active.x, event.clientY - active.y,
      { width: window.innerWidth, height: window.innerHeight }))
  }
  return <>{edges.map(edge => <div key={edge} className={css.resizeHandle} data-edge={edge}
    role="button" tabIndex={0} aria-label={`调整问答窗口大小：${labels[edge]}`} title="拖动调整窗口大小"
    onPointerDown={(event) => { begin(event, edge) }} onPointerMove={move}
    onPointerUp={() => { gesture.current = null }} onPointerCancel={() => { gesture.current = null }}
    onLostPointerCapture={() => { gesture.current = null }} onKeyDown={(event) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
      event.preventDefault(); event.stopPropagation()
      const step = event.shiftKey ? 40 : 16
      onResize(resizeAssistant(bounds, edge, event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0,
        event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0,
        { width: window.innerWidth, height: window.innerHeight }))
    }} />)}</>
}
