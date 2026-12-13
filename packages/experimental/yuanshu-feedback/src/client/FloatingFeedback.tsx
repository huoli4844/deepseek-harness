/** 悬浮反馈入口：管理按钮拖动与面板开关；不处理上传和后台请求。 */
import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { IconPaperclipOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { FeedbackT } from './feedback-locales.ts'
import { useFeedbackPanelDrag } from './use-feedback-panel-drag.ts'
import { FeedbackContainer } from './FeedbackContainer.tsx'
import css from './FloatingFeedback.module.css'

interface Point { readonly x: number; readonly y: number }
interface DragStart extends Point { readonly left: number; readonly top: number }

/** 渲染可拖动的工作台反馈入口与浮层。 */
export function FloatingFeedback({ t, pageTitle, pagePath }: {
  readonly t: FeedbackT
  readonly pageTitle: string
  readonly pagePath: string
}) {
  const surface = useRef<HTMLDivElement>(null)
  const start = useRef<DragStart | null>(null)
  const moved = useRef(false)
  const [position, setPosition] = useState<Point | null>(null)
  const [open, setOpen] = useState(false)
  const [location, setLocation] = useState({ pageTitle, pagePath })
  const panelDrag = useFeedbackPanelDrag(surface, open)
  const pointerDown = (event: PointerEvent<HTMLButtonElement>): void => {
    if (event.button !== 0 || !surface.current) return
    const bounds = surface.current.getBoundingClientRect()
    const button = event.currentTarget.getBoundingClientRect()
    start.current = { x: event.clientX, y: event.clientY,
      left: button.left - bounds.left, top: button.top - bounds.top }
    moved.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const pointerMove = (event: PointerEvent<HTMLButtonElement>): void => {
    if (!start.current || !surface.current) return
    const dx = event.clientX - start.current.x
    const dy = event.clientY - start.current.y
    if (Math.abs(dx) + Math.abs(dy) < 5 && !moved.current) return
    moved.current = true
    const bounds = surface.current.getBoundingClientRect()
    const button = event.currentTarget.getBoundingClientRect()
    setPosition({
      x: Math.max(0, Math.min(start.current.left + dx, bounds.width - button.width)),
      y: Math.max(0, Math.min(start.current.top + dy, bounds.height - button.height)),
    })
  }
  const pointerUp = (): void => { start.current = null }
  const click = (): void => {
    if (moved.current) { moved.current = false; return }
    if (!open) setLocation({ pageTitle, pagePath })
    setOpen(current => !current)
  }
  return <div ref={surface} className={css.surface}>
    <button type="button" className={css.trigger} style={position === null ? undefined : {
      left: position.x, top: position.y, right: 'auto', bottom: 'auto',
    }} aria-label={t('nav.issueFeedback')} aria-expanded={open}
    onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp}
    onPointerCancel={pointerUp} onClick={click}>
      <IconPaperclipOutlineRegular size={16} /><span>{t('nav.issueFeedback')}</span>
    </button>
    {open && <section ref={panelDrag.panel} className={css.panel}
      style={panelDrag.position ? { left: panelDrag.position.x, top: panelDrag.position.y, right: 'auto', bottom: 'auto' } : undefined}
      role="dialog" aria-label={t('nav.issueFeedback')}>
      <header className={css.header} {...panelDrag.handlers}>
        <strong>{t('nav.issueFeedback')}</strong>
        <button type="button" className={css.close} aria-label={t('feedback.close')}
          onClick={() => { setOpen(false) }}>×</button>
      </header>
      <FeedbackContainer t={t} pageTitle={location.pageTitle} pagePath={location.pagePath} />
    </section>}
  </div>
}
