/** 反馈面板标题拖动与窗口边界约束；只管理位置，不处理表单或后台请求。 */
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent, RefObject } from 'react'

interface Position { readonly x: number; readonly y: number }
interface Drag extends Position { readonly left: number; readonly top: number; readonly pointer: number }

/** 标题空白处可拖动，关闭按钮和其他交互控件不启动拖动。 */
export function useFeedbackPanelDrag(surface: RefObject<HTMLDivElement | null>, open: boolean) {
  const panel = useRef<HTMLElement>(null)
  const drag = useRef<Drag | null>(null)
  const [position, setPosition] = useState<Position | null>(null)
  const clamp = (x: number, y: number): Position => ({
    x: Math.max(0, Math.min(x, (surface.current?.clientWidth ?? 0) - (panel.current?.offsetWidth ?? 0))),
    y: Math.max(0, Math.min(y, (surface.current?.clientHeight ?? 0) - (panel.current?.offsetHeight ?? 0))),
  })
  useEffect(() => {
    if (!open || !surface.current || !panel.current) return
    const observer = new ResizeObserver(() => { setPosition(previous => previous ? clamp(previous.x, previous.y) : previous) })
    observer.observe(surface.current)
    observer.observe(panel.current)
    return () => { observer.disconnect(); drag.current = null }
  }, [open, surface])
  const down = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !panel.current || !surface.current
      || event.target instanceof Element && event.target.closest('button,input,textarea,select,a')) return
    const bounds = surface.current.getBoundingClientRect(), rect = panel.current.getBoundingClientRect()
    drag.current = { x: event.clientX, y: event.clientY, left: rect.left - bounds.left, top: rect.top - bounds.top,
      pointer: event.pointerId }
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const move = (event: PointerEvent<HTMLElement>) => {
    const start = drag.current
    if (!start || start.pointer !== event.pointerId) return
    setPosition(clamp(start.left + event.clientX - start.x, start.top + event.clientY - start.y))
  }
  const stop = () => { drag.current = null }
  return { panel, position, handlers: { onPointerDown: down, onPointerMove: move, onPointerUp: stop,
    onPointerCancel: stop, onLostPointerCapture: stop } }
}
