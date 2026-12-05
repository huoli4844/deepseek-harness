/** 工作台悬浮桌宠：悬停显示快捷操作，形象本身只负责拖动。 */
import { useEffect, useRef, useState } from 'react'
import type { DesktopPetPreferences, PetCharacter, PetCoordinates } from './desktop-pet.ts'
import type { PetReminder } from './desktop-pet-reminders.ts'
import { PetFanMenu } from './PetFanMenu.tsx'
import css from './DesktopPet.module.css'
import fanCss from './desktop-window-mode.module.css'

const PET_WIDTH = 76
const PET_HEIGHT = 82

/** 使用自绘矢量形象，避免外部模型素材授权与加载依赖。 */
export function PetPortrait({ character }: { readonly character: PetCharacter }) {
  return <svg viewBox="0 0 96 104" aria-hidden="true" className={css.portrait}>
    {character === 'robot' ? <>
      <path d="M48 12v10M42 11h12" className={css.line} />
      <rect x="13" y="24" width="70" height="64" rx="22" className={css.face} />
      <rect x="21" y="42" width="54" height="30" rx="13" className={css.muzzle} />
      <circle cx="36" cy="56" r="4" className={css.eye} /><circle cx="60" cy="56" r="4" className={css.eye} />
      <path d="M42 66q6 5 12 0" className={css.line} />
    </> : <>
      <path d="M17 41 15 9q14 5 25 18h16Q68 14 81 9l-3 32" className={css.face} />
      <path d="M24 24 22 36l11-11M72 24l2 12-11-11" className={css.ear} />
      <rect x="13" y="25" width="70" height="65" rx="31" className={css.face} />
      <ellipse cx="48" cy="68" rx="23" ry="17" className={css.muzzle} />
      <path d="M31 55q5-5 10 0M55 55q5-5 10 0" className={css.line} />
      <path d="m44 65 4 3 4-3M48 68q-4 6-9 4M48 68q4 6 9 4" className={css.line} />
      {character === 'fox' && <path d="M16 71q-5 22 15 24M80 71q5 22-15 24" className={css.cheek} />}
    </>}
  </svg>
}

/** 工作台内的固定入口；键盘与鼠标均可打开现有问答栏。 */
export function DesktopPet({ preferences, onPosition, rightOffset = 0, reminder, openCount,
  onMode, onTasks, onVoice }: {
  readonly preferences: DesktopPetPreferences
  readonly onPosition?: (coordinates: PetCoordinates) => void
  readonly rightOffset?: number
  readonly reminder?: PetReminder | undefined
  readonly openCount?: number | undefined
  readonly onMode: (mode: 'workbench' | 'chat' | 'pet') => void
  readonly onTasks: () => void
  readonly onVoice: (action: 'dialogue' | 'dictation') => void
}) {
  const figure = useRef<HTMLDivElement>(null)
  const gesture = useRef<{
    pointerId: number
    grabX: number
    grabY: number
    startX: number
    startY: number
    position?: PetCoordinates
  } | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [dragging, setDragging] = useState<PetCoordinates>()
  useEffect(() => {
    const parent = figure.current?.parentElement?.parentElement
    if (!parent) return
    const update = () => { setSize({ width: parent.clientWidth, height: parent.clientHeight }) }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(parent)
    return () => { observer.disconnect() }
  }, [preferences.enabled])
  if (!preferences.enabled) return null
  const coordinates = dragging ?? preferences.coordinates
  const anchored = coordinates !== undefined && size.width > PET_WIDTH && size.height > PET_HEIGHT
  const style = anchored ? { left: coordinates.x * (size.width - PET_WIDTH), top: coordinates.y * (size.height - PET_HEIGHT),
    right: 'auto', bottom: 'auto' } : preferences.position === 'right' ? { right: rightOffset + 18 } : undefined
  const fanSide = anchored && coordinates.x < .5 ? 'left' : preferences.position
  return <div className={[css.pet, fanCss.petHoverZone].join(' ')} data-character={preferences.character}
    data-position={fanSide} data-dragging={dragging !== undefined} style={style}>
    <PetFanMenu openCount={openCount} currentMode="workbench" onMode={onMode} onTasks={onTasks} onVoice={onVoice} />
    <div className={css.petFigure} ref={figure} role="img" aria-label="桌面宠物" title="悬停显示快捷操作，拖动调整位置"
      onPointerDown={(event) => {
        if (event.button !== 0) return
        const rect = event.currentTarget.getBoundingClientRect()
        gesture.current = { pointerId: event.pointerId, grabX: event.clientX - rect.left,
          grabY: event.clientY - rect.top, startX: event.clientX, startY: event.clientY }
        if ('setPointerCapture' in event.currentTarget) event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        const current = gesture.current
        const parent = event.currentTarget.parentElement?.parentElement
        if (current === null || current.pointerId !== event.pointerId) return
        if (parent === null || parent === undefined) return
        const rect = parent.getBoundingClientRect()
        const x = Math.min(1, Math.max(0, (event.clientX - rect.left - current.grabX) / Math.max(1, rect.width - PET_WIDTH)))
        const y = Math.min(1, Math.max(0, (event.clientY - rect.top - current.grabY) / Math.max(1, rect.height - PET_HEIGHT)))
        if (Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < 4
          && current.position === undefined) return
        current.position = { x, y }
        setDragging(current.position)
      }}
      onPointerUp={(event) => {
        if (gesture.current?.pointerId !== event.pointerId) return
        if (gesture.current.position) {
          onPosition?.(gesture.current.position)
        }
        gesture.current = null
        setDragging(undefined)
      }}
      onPointerCancel={() => { gesture.current = null; setDragging(undefined) }}>
      {reminder && <span className={css.reminder} role="status">
        {reminder.overdue ? '待办已逾期' : '待办即将到期'}：{reminder.title}
        {reminder.count > 1 ? `（共 ${reminder.count} 项）` : ''}
      </span>}
      <PetPortrait character={preferences.character} />
    </div>
  </div>
}
