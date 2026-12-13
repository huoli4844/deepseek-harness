/** 图表浮动提示：委托读取已渲染的数据标记，跟随鼠标并避开视口边界；不读取业务数据或调用接口。 */
import { useEffect, useState } from 'react'
import type { MouseEvent, FocusEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import css from './chart-hover.module.css'

interface HoverPoint {
  readonly text: string
  readonly x: number
  readonly y: number
}

function description(target: EventTarget | null): string | undefined {
  if (!(target instanceof Element)) return undefined
  const marked = target.closest('[data-chart-tip]')
  if (marked) return marked.getAttribute('data-chart-tip') || undefined
  const graphic = target.closest('svg')
  if (!graphic) return undefined
  let node: Element | null = target
  while (node && node !== graphic) {
    const title = [...node.children].find(child => child.tagName.toLowerCase() === 'title')?.textContent
    if (title?.trim()) return title.trim()
    node = node.parentElement
  }
  return undefined
}

/** 只包裹图表区域；透明命中层使用 data-chart-tip 提供完整数值，支持键盘焦点。 */
export function ChartHover({ children }: { readonly children: ReactNode }) {
  const [point, setPoint] = useState<HoverPoint>()
  const visible = point !== undefined
  useEffect(() => {
    if (!visible) return
    const clear = () => { setPoint(undefined) }
    // 提示位于门户中，祖先容器滚动时也要清除，避免停留在旧坐标。
    window.addEventListener('scroll', clear, true)
    window.addEventListener('resize', clear)
    return () => {
      window.removeEventListener('scroll', clear, true)
      window.removeEventListener('resize', clear)
    }
  }, [visible])
  const move = (event: MouseEvent<HTMLDivElement>) => {
    const text = description(event.target)
    setPoint(text ? { text, x: event.clientX, y: event.clientY } : undefined)
  }
  const focus = (event: FocusEvent<HTMLDivElement>) => {
    const text = description(event.target)
    const bounds = event.target.getBoundingClientRect()
    setPoint(text ? { text, x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 } : undefined)
  }
  const flipX = point !== undefined && point.x > window.innerWidth / 2
  const flipY = point !== undefined && point.y > window.innerHeight / 2
  return <div className={css.boundary} onMouseMove={move} onMouseOver={move} onMouseLeave={() => { setPoint(undefined) }}
    onFocus={focus} onBlur={() => { setPoint(undefined) }} onScrollCapture={() => { setPoint(undefined) }}>
    {children}
    {point && createPortal(<div role="tooltip" className={css.tip} style={{
      left: point.x + (flipX ? -12 : 12), top: point.y + (flipY ? -12 : 12),
      transform: `translate(${flipX ? '-100%' : '0'},${flipY ? '-100%' : '0'})`,
    }}>{point.text}</div>, document.body)}
  </div>
}
