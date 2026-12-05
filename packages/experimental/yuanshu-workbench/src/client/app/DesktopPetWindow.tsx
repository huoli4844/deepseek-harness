/** 独立桌宠窗口的可见控件；只发送用户选择，不管理会话和桌面窗口。 */
import { useRef, useState, type ReactNode } from 'react'
import { PetPortrait } from './DesktopPet.tsx'
import { PetFanMenu } from './PetFanMenu.tsx'
import type { DesktopPetPreferences } from './desktop-pet.ts'
import type { PetReminder } from './desktop-pet-reminders.ts'
import { movePetWindow } from './desktop-window-mode.ts'
import css from './desktop-window-mode.module.css'

interface PetDragGesture {
  pointerId: number
  grabX: number
  grabY: number
  frame: number | undefined
  target?: { x: number; y: number }
}

type PetEdge = 'top' | 'bottom' | 'left' | 'right'
const edgeKey = 'yuanshu-pet-window-edge'

function savedEdge(): PetEdge {
  try {
    const value = localStorage.getItem(edgeKey)
    if (value === 'top' || value === 'left' || value === 'right') return value
  } catch { /* 存储不可用时按底部显示。 */ }
  return 'bottom'
}

/** 悬停或聚焦桌宠时显示弧形快捷工具栏。 */
export function DesktopPetWindow({ preferences, reminder, openCount, appearanceClass, error,
  onVoice, onMode, onTasks, voicePanel, voiceWorkspaceTitle, onCloseVoice }: {
  readonly preferences: DesktopPetPreferences
  readonly reminder?: PetReminder | undefined
  readonly openCount?: number | undefined
  readonly appearanceClass: string
  readonly onVoice: (action: 'dialogue' | 'dictation') => void
  readonly onMode: (mode: 'workbench' | 'chat' | 'pet') => void
  readonly onTasks: () => void
  readonly error?: string
  readonly voicePanel?: ReactNode
  readonly voiceWorkspaceTitle?: string | undefined
  readonly onCloseVoice?: () => void
}) {
  const gesture = useRef<PetDragGesture | null>(null)
  const [edge, setEdge] = useState(savedEdge)
  const sendPosition = (x: number, y: number) => {
    void movePetWindow(x, y).then((next) => {
      setEdge(next)
      try { localStorage.setItem(edgeKey, next) } catch { /* 本次位置仍有效。 */ }
    }).catch(() => {})
  }
  return <div id="yuanshu-pet-portal" className={[css.petWindow, appearanceClass].join(' ')}
    data-voice-open={voicePanel ? 'true' : undefined} data-edge={voicePanel ? 'bottom' : edge}>
    {voicePanel && <section className={css.petVoicePanel} aria-label="桌宠语音会话">
      <div className={css.petVoiceHeader}><strong>{voiceWorkspaceTitle ?? '未关联工作区'} · 智能问答</strong>
        <button type="button" onClick={onCloseVoice} aria-label="收起语音面板">×</button></div>
      {voicePanel}
    </section>}
    <div className={css.petStage}>
      <div className={css.petWindowPortrait} role="img" aria-label="桌面宠物"
        title={reminder?.title ?? '拖动桌面宠物'}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          const rect = event.currentTarget.getBoundingClientRect()
          gesture.current = { pointerId: event.pointerId, grabX: event.clientX - rect.left,
            grabY: event.clientY - rect.top, frame: undefined }
          if ('setPointerCapture' in event.currentTarget) event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerMove={(event) => {
          const current = gesture.current
          if (current === null || current.pointerId !== event.pointerId) return
          current.target = { x: event.screenX - current.grabX, y: event.screenY - current.grabY }
          if (current.frame !== undefined) return
          current.frame = requestAnimationFrame(() => {
            current.frame = undefined
            if (gesture.current === current && current.target) sendPosition(current.target.x, current.target.y)
          })
        }}
        onPointerUp={(event) => {
          const current = gesture.current
          if (current === null || current.pointerId !== event.pointerId) return
          if (current.frame !== undefined) cancelAnimationFrame(current.frame)
          if (current.target) sendPosition(current.target.x, current.target.y)
          gesture.current = null
        }}
        onPointerCancel={() => {
          if (gesture.current?.frame !== undefined) cancelAnimationFrame(gesture.current.frame)
          gesture.current = null
        }}>
        <PetPortrait character={preferences.character} />
      </div>
      <PetFanMenu openCount={openCount} currentMode="pet" onMode={onMode} onTasks={onTasks} onVoice={onVoice} />
    </div>
    {error && <span className={css.petWindowError} role="alert">{error}</span>}
  </div>
}
