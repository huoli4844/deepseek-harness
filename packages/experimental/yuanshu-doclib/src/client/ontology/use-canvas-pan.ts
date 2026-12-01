/** 在视口坐标中跟踪指针，画布缩放后仍按鼠标实际移动距离平移。 */
import { useRef, useState, type PointerEvent } from 'react'

/** 空白画布使用指针捕获，节点继续处理自己的拖动与点击。 */
export function useCanvasPan() {
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const drag = useRef<{ pointer: number; left: number; top: number } | undefined>(undefined)
  function reset() {
    drag.current = undefined
    setOffset({ x: 0, y: 0 })
  }
  return { offset, reset, handlers: {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      const target = event.target
      if (event.button !== 0 || !event.isPrimary || !(target instanceof Element) || target.closest('[data-box],button,input')) return
      event.preventDefault()
      drag.current = { pointer: event.pointerId, left: event.clientX - offset.x, top: event.clientY - offset.y }
      event.currentTarget.setPointerCapture(event.pointerId)
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const active = drag.current
      if (active?.pointer !== event.pointerId) return
      setOffset({ x: event.clientX - active.left, y: event.clientY - active.top })
    },
    onLostPointerCapture(event: PointerEvent<HTMLDivElement>) {
      if (drag.current?.pointer === event.pointerId) drag.current = undefined
    },
  } }
}
