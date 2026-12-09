/** 文档生成分栏的鼠标与键盘交互；只向容器回报宽度比例。 */
import { useRef } from 'react'
import css from './templates.module.css'

/** 分隔线捕获指针，经过 PDF 预览时仍可继续拖动。 */
export function TemplateDivider({ percent, resize }: {
  readonly percent: number
  readonly resize: (percent: number) => void
}) {
  const drag = useRef<{ readonly x: number; readonly percent: number; readonly width: number }>(undefined)
  const bounded = (value: number) => { resize(Math.max(25, Math.min(65, value))) }
  return <div className={css.divider} role="separator" tabIndex={0} aria-orientation="vertical"
    aria-label="调整目录与预览宽度" title="拖动调整目录与预览宽度" aria-valuemin={25} aria-valuemax={65} aria-valuenow={Math.round(percent)}
    onPointerDown={(event) => {
      if (event.button !== 0) return
      const width = event.currentTarget.parentElement?.getBoundingClientRect().width
      if (!width) return
      event.preventDefault()
      event.currentTarget.focus()
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { x: event.clientX, percent, width }
    }}
    onPointerMove={(event) => {
      const active = drag.current
      if (!active || !event.currentTarget.hasPointerCapture(event.pointerId)) return
      bounded(active.percent + 100 * (event.clientX - active.x) / active.width)
    }}
    onLostPointerCapture={() => { drag.current = undefined }}
    onKeyDown={(event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      bounded(percent + (event.key === 'ArrowLeft' ? -2 : 2))
    }} />
}
