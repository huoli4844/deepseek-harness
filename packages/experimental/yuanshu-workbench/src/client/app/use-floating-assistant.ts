/** 悬浮问答交互容器：编排移动、八方向缩放与本机布局恢复，不访问后台。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import type { FloatingAssistantBounds, FloatingResizeEdge } from './floating-assistant-model.ts'
import { readFloatingAssistantBounds, saveFloatingAssistantBounds } from './floating-assistant-source.ts'
import { fitFloatingAssistant, initialFloatingAssistant, resizeFloatingAssistant } from './floating-assistant-viewmodel.ts'
export { fitFloatingAssistant } from './floating-assistant-viewmodel.ts'

/** 仅在悬浮且非全屏时接管几何；退出交互时保存，卸载时释放监听与指针捕获。 */
export function useFloatingAssistant(enabled: boolean) {
  const [bounds, setBounds] = useState<FloatingAssistantBounds | undefined>(readFloatingAssistantBounds)
  const current = useRef(bounds); current.current = bounds
  const cleanup = useRef<(() => void) | undefined>(undefined)
  useEffect(() => {
    if (!enabled) { cleanup.current?.(); return }
    setBounds(value => fitFloatingAssistant(value ?? initialFloatingAssistant(window.innerWidth, window.innerHeight),
      window.innerWidth, window.innerHeight))
  }, [enabled])
  useEffect(() => {
    const resize = () => {
      cleanup.current?.()
      const value = current.current
      if (!value) return
      const fitted = fitFloatingAssistant(value, window.innerWidth, window.innerHeight)
      setBounds(fitted); saveFloatingAssistantBounds(fitted)
    }
    window.addEventListener('resize', resize)
    return () => { window.removeEventListener('resize', resize); cleanup.current?.() }
  }, [])
  const begin = useCallback((event: ReactPointerEvent, edge?: FloatingResizeEdge) => {
    if (!enabled || event.button !== 0) return
    if (!edge && event.target instanceof Element
      && event.target.closest('button,input,select,textarea,a,[role="tab"]')) return
    const panel = event.currentTarget.closest('aside')
    if (!panel) return
    event.preventDefault(); event.stopPropagation(); cleanup.current?.()
    const rect = panel.getBoundingClientRect(), x = event.clientX, y = event.clientY
    const initial = fitFloatingAssistant({ x: rect.left, y: rect.top, width: rect.width, height: rect.height },
      window.innerWidth, window.innerHeight)
    let last = initial
    const target = event.currentTarget
    try { target.setPointerCapture(event.pointerId) } catch { /* 测试或无活动指针时仍可使用窗口事件。 */ }
    const move = (next: PointerEvent) => {
      const dx = next.clientX - x, dy = next.clientY - y
      last = edge ? resizeFloatingAssistant(initial, edge, dx, dy, window.innerWidth, window.innerHeight)
        : fitFloatingAssistant({ ...initial, x: initial.x + dx, y: initial.y + dy }, window.innerWidth, window.innerHeight)
      current.current = last; setBounds(last)
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
      window.removeEventListener('pointercancel', stop)
      try { target.releasePointerCapture(event.pointerId) } catch { /* 指针已释放或组件已卸载。 */ }
      saveFloatingAssistantBounds(last)
      cleanup.current = undefined
    }
    cleanup.current = stop
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop, { once: true })
    window.addEventListener('pointercancel', stop, { once: true })
  }, [enabled])
  const drag = useCallback((event: ReactPointerEvent) => { begin(event) }, [begin])
  const resize = useCallback((event: ReactPointerEvent, edge: FloatingResizeEdge = 'se') => { begin(event, edge) }, [begin])
  const keyboardResize = useCallback((event: ReactKeyboardEvent, edge: FloatingResizeEdge) => {
    if (!enabled || !current.current || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
    event.preventDefault(); event.stopPropagation()
    const step = event.shiftKey ? 20 : 8
    const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
    const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
    const value = resizeFloatingAssistant(current.current, edge, dx, dy, window.innerWidth, window.innerHeight)
    current.current = value; setBounds(value); saveFloatingAssistantBounds(value)
  }, [enabled])
  const style: CSSProperties | undefined = enabled && bounds ? {
    position: 'fixed', inset: 'auto', left: bounds.x, top: bounds.y, width: bounds.width, height: bounds.height,
    maxWidth: 'none', maxHeight: 'none', minWidth: 0, minHeight: 0,
  } : undefined
  return { style, drag, resize, keyboardResize }
}
