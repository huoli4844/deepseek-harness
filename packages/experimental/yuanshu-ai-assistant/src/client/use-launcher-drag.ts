/** AI 入口拖动容器；区分点击与拖动，捕获指针并保存位置，不启动会话或请求后台。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent, KeyboardEvent } from 'react'
import { fitLauncher } from './launcher-position.ts'
import type { LauncherPosition } from './launcher-position.ts'
import { readLauncherPosition, saveLauncherPosition } from './launcher-source.ts'

/** 全页面入口共享同一位置，跨页面和重新加载后恢复；键盘方向键可微调。 */
export function useLauncherDrag(launch: () => void, visible: boolean) {
  const button = useRef<HTMLButtonElement>(null)
  const [position, setPosition] = useState(readLauncherPosition)
  const current = useRef(position)
  const gesture = useRef<{ id: number; x: number; y: number; left: number; top: number } | undefined>(undefined)
  const moved = useRef(false)
  const place = useCallback((point: LauncherPosition, persist: boolean) => {
    const rect = button.current?.getBoundingClientRect()
    if (!rect) return
    const next = fitLauncher(point, window.innerWidth, window.innerHeight, rect.width, rect.height)
    current.current = next; setPosition(next)
    if (persist) saveLauncherPosition(next)
  }, [])
  useEffect(() => {
    const resize = () => { if (current.current) place(current.current, true) }
    resize()
    window.addEventListener('resize', resize)
    return () => { window.removeEventListener('resize', resize); gesture.current = undefined }
  }, [place, visible])
  const down = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || !event.isPrimary) return
    const rect = event.currentTarget.getBoundingClientRect()
    moved.current = false
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top }
    event.currentTarget.setPointerCapture(event.pointerId)
  }, [])
  const move = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    const start = gesture.current
    if (!start || start.id !== event.pointerId) return
    const dx = event.clientX - start.x, dy = event.clientY - start.y
    if (!moved.current && Math.hypot(dx, dy) < 5) return
    moved.current = true
    event.preventDefault()
    place({ x: start.left + dx, y: start.top + dy }, false)
  }, [place])
  const stop = useCallback((event: PointerEvent<HTMLButtonElement>) => {
    if (gesture.current?.id !== event.pointerId) return
    gesture.current = undefined
    if (moved.current && current.current) saveLauncherPosition(current.current)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }, [])
  const click = useCallback(() => {
    if (moved.current) { moved.current = false; return }
    launch()
  }, [launch])
  const keyDown = useCallback((event: KeyboardEvent<HTMLButtonElement>) => {
    const offset = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[event.key]
    if (!offset) return
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    const point = current.current ?? { x: rect.left, y: rect.top }
    place({ x: point.x + (offset[0] ?? 0), y: point.y + (offset[1] ?? 0) }, true)
  }, [place])
  return { ref: button, style: position ? { left: position.x, top: position.y, right: 'auto', bottom: 'auto' } : undefined,
    onPointerDown: down, onPointerMove: move, onPointerUp: stop, onPointerCancel: stop, onLostPointerCapture: stop,
    onClick: click, onKeyDown: keyDown }
}
