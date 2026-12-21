/** 管理内容页标签导航；仅组织页内信息，不引入侧栏或数据访问。 */
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import css from './management.module.css'

/** 标签项以受控值切换，支持左右方向键、首尾键与溢出滚动提示；segmented 用于中心级分段导航。 */
export function ManagementTabs({ label, items, value, onChange, variant = 'underline' }: {
  readonly label: string
  readonly items: readonly { readonly id: string; readonly label: string }[]
  readonly value: string
  readonly onChange: (value: string) => void
  readonly variant?: 'underline' | 'segmented'
}) {
  const prefix = useId()
  const viewportRef = useRef<HTMLDivElement>(null)
  const [overflow, setOverflow] = useState({ left: false, right: false })
  const updateOverflow = useCallback(() => {
    const viewport = viewportRef.current
    if (viewport === null) return
    setOverflow({
      left: viewport.scrollLeft > 1,
      right: viewport.scrollLeft + viewport.clientWidth < viewport.scrollWidth - 1,
    })
  }, [])
  useEffect(() => {
    const viewport = viewportRef.current
    if (viewport === null) return
    updateOverflow()
    viewport.addEventListener('scroll', updateOverflow, { passive: true })
    window.addEventListener('resize', updateOverflow)
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(updateOverflow) : undefined
    observer?.observe(viewport)
    return () => {
      viewport.removeEventListener('scroll', updateOverflow)
      window.removeEventListener('resize', updateOverflow)
      observer?.disconnect()
    }
  }, [updateOverflow, items.length])
  useEffect(() => {
    const viewport = viewportRef.current
    if (viewport === null) return
    const active = viewport.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')
    if (active === null || viewport.scrollWidth <= viewport.clientWidth) return
    const centered = active.offsetLeft - Math.max(0, (viewport.clientWidth - active.offsetWidth) / 2)
    if (Number.isFinite(centered)) {
      viewport.scrollLeft = Math.max(0, centered)
      updateOverflow()
    }
  }, [value, items.length, updateOverflow])
  const scrollByPage = useCallback((direction: -1 | 1) => {
    const viewport = viewportRef.current
    if (viewport === null) return
    viewport.scrollLeft += direction * Math.max(120, viewport.clientWidth * 0.6)
    updateOverflow()
  }, [updateOverflow])
  const keyboard = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = event.key === 'ArrowRight' ? (index + 1) % items.length
      : event.key === 'ArrowLeft' ? (index + items.length - 1) % items.length
        : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : undefined
    if (next === undefined) return
    const item = items[next]
    if (!item) return
    event.preventDefault(); onChange(item.id)
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus()
  }
  return <div className={css.tabsShell}>
    {overflow.left && <button type="button" className={css.tabsScroll} aria-label={`向左滚动${label}`}
      onClick={() => { scrollByPage(-1) }}>‹</button>}
    <div ref={viewportRef} className={variant === 'segmented' ? css.tabsSegmented : css.tabs}
      role="tablist" aria-label={label}>{items.map((item, index) =>
        <button type="button" role="tab" key={item.id} id={`${prefix}-${item.id}`} aria-selected={value === item.id}
          tabIndex={value === item.id ? 0 : -1} onClick={() => { onChange(item.id) }}
          onKeyDown={(event) => { keyboard(event, index) }}>{item.label}</button>)}</div>
    {overflow.right && <button type="button" className={css.tabsScroll} aria-label={`向右滚动${label}`}
      onClick={() => { scrollByPage(1) }}>›</button>}
  </div>
}
