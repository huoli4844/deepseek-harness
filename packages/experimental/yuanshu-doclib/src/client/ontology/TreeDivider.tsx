/** 拖拽时捕获指针，以流程树所在的容器为坐标原点。 */
import type { DoclibT } from '../model.ts'
import css from './ontology.module.css'

/** 用百分比保存分栏位置，窗口缩放时为右侧保留空间。 */
export function TreeDivider({ percent, resize, t }: {
  readonly percent: number
  readonly resize: (n: number) => void
  readonly t: DoclibT
}) {
  const bounded = (n: number) => { resize(Math.max(10, Math.min(55, n))) }
  return <div className={css.divider} role="separator" tabIndex={0} aria-orientation="vertical"
    aria-label={t('doclib.owl.resize')} title={t('doclib.owl.resize')} aria-valuemin={10} aria-valuemax={55} aria-valuenow={Math.round(percent)}
    onPointerDown={(event) => {
      if (event.button !== 0) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
    }}
    onPointerMove={(event) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
      const area = event.currentTarget.parentElement?.getBoundingClientRect()
      if (area?.width) bounded(100 * (event.clientX - area.left) / area.width)
    }}
    onPointerUp={(event) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    }}
    onKeyDown={(event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      event.preventDefault()
      bounded(percent + (event.key === 'ArrowLeft' ? -2 : 2))
    }} />
}
