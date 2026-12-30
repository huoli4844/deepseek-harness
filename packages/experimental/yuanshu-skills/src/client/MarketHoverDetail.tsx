/** 元枢市场卡片悬停详情：根据视口剩余空间自适应定位，避免浮层被页面边缘截断。 */
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import css from './skills.module.css'

/** 悬停详情中的一条字段。 */
export interface MarketHoverDetailField {
  readonly label: string
  readonly value: string
}

/** 详情浮层位置。 */
export interface MarketHoverDetailPosition {
  readonly top: number
  readonly left: number
}

/** 悬停详情状态与引用。 */
export interface MarketHoverDetailState {
  readonly open: boolean
  readonly position: MarketHoverDetailPosition | undefined
  readonly cardRef: RefObject<HTMLElement | null>
  readonly tooltipRef: RefObject<HTMLDivElement | null>
  readonly show: () => void
  readonly hide: () => void
}

/**
 * 管理市场卡片的悬停详情开关与自适应定位。
 * @returns 卡片引用、浮层引用、开关状态与显示隐藏回调。
 */
export function useMarketHoverDetail(): MarketHoverDetailState {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<MarketHoverDetailPosition>()
  const cardRef = useRef<HTMLElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const show = useCallback(() => { setOpen(true) }, [])
  const hide = useCallback(() => { setOpen(false); setPosition(undefined) }, [])
  useLayoutEffect(() => {
    if (!open) return
    const updatePosition = (): void => {
      const cardElement = cardRef.current
      const tooltipElement = tooltipRef.current
      if (cardElement === null || tooltipElement === null) return
      const gap = 8
      const margin = 8
      const cardRect = cardElement.getBoundingClientRect()
      const tooltipWidth = tooltipElement.offsetWidth
      const tooltipHeight = tooltipElement.offsetHeight
      const spaceBelow = window.innerHeight - cardRect.bottom - gap - margin
      const spaceAbove = cardRect.top - gap - margin
      const placeAbove = spaceBelow < tooltipHeight && spaceAbove > spaceBelow
      const rawTop = placeAbove ? cardRect.top - gap - tooltipHeight : cardRect.bottom + gap
      const top = Math.min(Math.max(rawTop, margin), Math.max(margin, window.innerHeight - tooltipHeight - margin))
      const left = Math.min(Math.max(cardRect.left, margin), Math.max(margin, window.innerWidth - tooltipWidth - margin))
      setPosition({ top, left })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])
  return { open, position, cardRef, tooltipRef, show, hide }
}

/**
 * 渲染卡片悬停详情浮层。
 * @param props - 开关、位置、引用与详情内容。
 * @returns 详情浮层，未打开时返回 null。
 */
export function MarketHoverDetail({ open, position, tooltipRef, title, kindLabel, description, fields, hint }: {
  readonly open: boolean
  readonly position: MarketHoverDetailPosition | undefined
  readonly tooltipRef: RefObject<HTMLDivElement | null>
  readonly title: string
  readonly kindLabel: string
  readonly description: string
  readonly fields: readonly MarketHoverDetailField[]
  readonly hint: string
}) {
  if (!open) return null
  return <div ref={tooltipRef} className={css.hoverDetail} role="tooltip"
    style={{ top: position?.top, left: position?.left, visibility: position === undefined ? 'hidden' : 'visible' }}>
    <header className={css.hoverDetailHead}>
      <strong>{title}</strong>
      <span>{kindLabel}</span>
    </header>
    {description !== '' && <p className={css.hoverDetailDescription}>{description}</p>}
    <dl className={css.hoverDetailList}>
      {fields.map(field => <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}
    </dl>
    <p className={css.hoverDetailHint}>{hint}</p>
  </div>
}
