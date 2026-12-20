/** 数字人浮层负责形象、拖动和交互，待办导航由当前租户提供。 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import {
  movePetWindow, switchWindowMode, useLocaleText, type AssistantService, type AvatarVoice,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import {
  AVATAR_SELECTION_EVENT, AVATAR_SELECTION_KEY, DEFAULT_AVATAR_SELECTION, isClickMovement, isPetWindowMode, mouthOpenFromRms,
  readAvatarSelection, type AvatarModelKind,
} from './avatar-model.ts'
import { avatarOverlayView } from './avatar-viewmodel.ts'
import { findBuiltinAvatar } from './builtin-avatars.ts'
import { loadAvatarModel } from './model-store.ts'
import { consumeTodoNavigation, openWorkbenchTodos } from './todo-navigation.ts'
import { createAvatarScene, type AvatarScene } from './vrm-scene.ts'
import css from './avatar.module.css'

type OverlayProps = { readonly assistant?: AssistantService }
const inactive = () => () => {}
const unavailable = () => undefined
const idle = () => ''
const off = () => false

/** 判断语音是否处于待唤醒：优先读取阶段标识，兼容只有文本状态的历史实现。 */
function isWaitingVoice(voice: AvatarVoice | undefined, status: string): boolean {
  const read = voice !== undefined && 'phase' in voice ? voice.phase : undefined
  if (typeof read === 'function') return (read as () => string | undefined)() === 'waiting'
  return status.startsWith('待唤醒')
}

/** 拖动过程中的指针起点与浮层基准位置快照。 */
interface DragState {
  readonly startX: number
  readonly startY: number
  readonly baseLeft: number
  readonly baseTop: number
  readonly grabX: number
  readonly grabY: number
  moved: boolean
  frame: number | undefined
  target?: { x: number; y: number }
}

/** 浮层自由定位状态：null 表示沿用样式表默认的右下角停靠。 */
type OverlayPosition = { readonly left: number; readonly top: number } | null

/** 形象浮层：右下角展示 3D 模型或 2D 立绘；数字人小窗内整体接管窗口并支持系统级拖动。 */
export function AvatarOverlay({ assistant }: OverlayProps) {
  const t = useLocaleText()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const sceneRef = useRef<AvatarScene | undefined>(undefined)
  const sectionRef = useRef<HTMLElement>(null)
  const dragRef = useRef<DragState | undefined>(undefined)
  const blobUrlRef = useRef<string | undefined>(undefined)
  const [pet] = useState(isPetWindowMode)
  const [position, setPosition] = useState<OverlayPosition>(null)
  const [dragging, setDragging] = useState(false)
  const [hidden, setHidden] = useState(false)
  const voice = useSyncExternalStore(assistant?.voice.subscribe ?? inactive, assistant?.voice.getSnapshot ?? unavailable)
  const phrase = useSyncExternalStore(assistant?.wakePhrase.subscribe ?? inactive, assistant?.wakePhrase.getSnapshot ?? idle)
  const status = useSyncExternalStore(voice?.subscribe ?? inactive, voice?.getSnapshot ?? idle)
  const wake = useSyncExternalStore(voice?.subscribe ?? inactive, voice?.wakeEnabled ?? off)
  const [subtitles, setSubtitles] = useState(false)
  const caption = useSyncExternalStore(subtitles ? voice?.subscribe ?? inactive : inactive, subtitles ? voice?.caption ?? idle : idle)
  const [missing, setMissing] = useState(false)
  const toggleVoice = useCallback(() => {
    setMissing(!voice)
    voice?.toggle()
  }, [voice])
  useEffect(() => {
    if (hidden) return
    window.addEventListener('yuanshu-avatar-voice-toggle', toggleVoice)
    return () => {
      voice?.stop()
      window.removeEventListener('yuanshu-avatar-voice-toggle', toggleVoice)
    }
  }, [hidden, toggleVoice, voice])
  const [webgl, setWebgl] = useState(true)
  const [load, setLoad] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [hasModel, setHasModel] = useState(false)
  useEffect(() => {
    if (hidden || !hasModel || load !== 'ready' || !voice) return
    const visibility = () => {
      if (document.hidden) voice.stop()
      else voice.resumeWake?.()
    }
    visibility()
    const unsubscribe = assistant?.identity.subscribe(visibility)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      unsubscribe?.()
      document.removeEventListener('visibilitychange', visibility)
      voice.stop()
    }
  }, [assistant, hidden, hasModel, load, voice])
  const [kind, setKind] = useState<AvatarModelKind>('vrm')
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined)
  const [selectionTick, setSelectionTick] = useState(0)
  useEffect(() => { voice?.setAvatar?.(readAvatarSelection()) }, [voice, selectionTick])
  const channel = assistant?.reminders
  const source = useSyncExternalStore(channel?.source.subscribe ?? inactive, channel?.source.getSnapshot ?? unavailable)
  useEffect(() => {
    if (!pet && source?.open && consumeTodoNavigation()) source.open()
  }, [pet, source])
  const notice = useSyncExternalStore(channel?.message.subscribe ?? inactive, channel?.message.getSnapshot ?? idle)
  useEffect(() => {
    channel?.visible.set(!hidden && hasModel && load === 'ready')
    return () => { channel?.visible.set(false) }
  }, [channel, hidden, hasModel, load])

  /** 释放当前 2D 立绘的 Object URL；内置资源 URL 不入 ref，切换时无需回收。 */
  const revokeBlobUrl = useCallback(() => {
    const url = blobUrlRef.current
    if (url !== undefined) { URL.revokeObjectURL(url); blobUrlRef.current = undefined }
  }, [])
  useEffect(() => revokeBlobUrl, [revokeBlobUrl])

  /** 展示 2D 立绘：自定义字节生成 Object URL，内置形象直接使用打包资源地址。 */
  const applyImage = useCallback((source: { readonly bytes?: ArrayBuffer; readonly url?: string }) => {
    revokeBlobUrl()
    if (source.url !== undefined) {
      setImageUrl(source.url)
    } else if (source.bytes !== undefined) {
      const url = URL.createObjectURL(new Blob([source.bytes]))
      blobUrlRef.current = url
      setImageUrl(url)
    } else { return }
    setKind('image')
    setHasModel(true)
    setLoad('ready')
  }, [revokeBlobUrl])

  // 从立绘切换到模型时先挂载画布，避免口型仍指向已经卸载的场景。
  const [model, setModel] = useState<ArrayBuffer>()
  useEffect(() => {
    if (!model || hidden || kind !== 'vrm') return
    const canvas = canvasRef.current
    if (canvas === null) return
    let scene: AvatarScene
    try { scene = createAvatarScene(canvas) } catch { setWebgl(false); setLoad('failed'); return }
    sceneRef.current = scene
    void scene.loadModel(model).then(() => {
      if (sceneRef.current === scene) { setHasModel(true); setLoad('ready') }
    }).catch(() => { if (sceneRef.current === scene) setLoad('failed') })
    return () => { scene.dispose(); sceneRef.current = undefined }
  }, [kind, model, hidden])

  useEffect(() => {
    if (hidden || kind !== 'vrm' || !hasModel || load !== 'ready') return
    const unsubscribe = voice?.onVolume?.((rms) => { sceneRef.current?.setMouthOpen(mouthOpenFromRms(rms)) })
    return () => { unsubscribe?.(); sceneRef.current?.setMouthOpen(0) }
  }, [kind, hasModel, load, voice, hidden])

  /** 按设置中的选择装载形象：内置即选即用，自定义读本机存储，缺失回退默认内置。 */
  useEffect(() => {
    const id = readAvatarSelection()
    const builtin = findBuiltinAvatar(id)
    setModel(undefined)
    if (builtin !== undefined) { applyImage({ url: builtin.url }); return }
    let cancelled = false
    void loadAvatarModel().then((data) => {
      if (cancelled) return
      if (data === undefined) {
        const fallback = findBuiltinAvatar(DEFAULT_AVATAR_SELECTION)
        if (fallback !== undefined) { applyImage({ url: fallback.url }) }
        return
      }
      if (data.kind === 'image') { applyImage({ bytes: data.bytes }); return }
      setWebgl(true); setLoad('loading'); setKind('vrm'); setModel(data.bytes)
    }).catch(() => { if (!cancelled) setLoad('failed') })
    return () => { cancelled = true }
  }, [applyImage, selectionTick])

  /** 设置分区保存选择后广播，本窗口的 storage 事件覆盖多窗口场景；两者都触发重新装载。 */
  useEffect(() => {
    const reload = (event: Event) => {
      if (event instanceof StorageEvent && event.key !== null && event.key !== AVATAR_SELECTION_KEY) return
      setSelectionTick(tick => tick + 1)
    }
    window.addEventListener(AVATAR_SELECTION_EVENT, reload)
    window.addEventListener('storage', reload)
    return () => {
      window.removeEventListener(AVATAR_SELECTION_EVENT, reload)
      window.removeEventListener('storage', reload)
    }
  }, [])

  const openTodos = () => {
    if (!pet) return source?.open?.()
    voice?.stop()
    void openWorkbenchTodos().catch(() => { voice?.resumeWake?.() })
  }

  /** 只有明确点击文字入口才打开问答浮窗。 */
  const openAssistant = useCallback(() => {
    if (!isWaitingVoice(voice, voice?.getSnapshot() ?? '')) { voice?.stop(); voice?.resumeWake?.() }
    assistant?.request()
  }, [assistant, voice])
  const onPointerDown = useCallback((event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return
    const rect = sectionRef.current?.getBoundingClientRect()
    if (rect === undefined) return
    dragRef.current = {
      startX: event.clientX, startY: event.clientY, baseLeft: rect.left, baseTop: rect.top,
      grabX: event.clientX - rect.left, grabY: event.clientY - rect.top, moved: false, frame: undefined,
    }
    setDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }, [])
  const onPointerMove = useCallback((event: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current
    if (drag === undefined) return
    const deltaX = event.clientX - drag.startX
    const deltaY = event.clientY - drag.startY
    if (!drag.moved && !isClickMovement(deltaX, deltaY)) drag.moved = true
    if (!drag.moved) return
    if (pet) {
      // 数字人小窗：拖动移动整个系统窗口（屏幕坐标 + rAF 节流）；桌面桥不可用时回退为窗口内定位。
      drag.target = { x: event.screenX - drag.grabX, y: event.screenY - drag.grabY }
      if (drag.frame !== undefined) return
      drag.frame = requestAnimationFrame(() => {
        drag.frame = undefined
        const current = dragRef.current
        if (current !== drag || current.target === undefined) return
        void movePetWindow(current.target.x, current.target.y)
          .catch(() => {
            setPosition({ left: event.clientX - drag.grabX, top: event.clientY - drag.grabY })
          })
      })
      return
    }
    setPosition({ left: drag.baseLeft + deltaX, top: drag.baseTop + deltaY })
  }, [pet])
  const onPointerUp = useCallback(() => {
    const drag = dragRef.current
    if (drag?.frame !== undefined) cancelAnimationFrame(drag.frame)
    dragRef.current = undefined
    setDragging(false)
    if (drag !== undefined && !drag.moved) toggleVoice()
  }, [toggleVoice])
  const backToWorkbench = useCallback(() => {
    voice?.stop()
    void switchWindowMode('workbench').catch(() => {})
  }, [voice])
  /** 浮层一键切换数字人小窗：主窗口重建为透明置顶小窗，形象可拖到软件外。 */
  const switchToPet = useCallback(() => {
    voice?.stop()
    void switchWindowMode('pet').catch(() => {})
  }, [voice])
  if (hidden) return null
  const view = avatarOverlayView({ webgl, load, hasModel, kind }, t)
  const positionStyle = position === null ? undefined
    : { left: position.left, top: position.top, right: 'auto' as const, bottom: 'auto' as const }
  return <section
    ref={sectionRef}
    className={dragging ? `${css.overlay} ${css.overlayDragging}` : css.overlay}
    style={positionStyle}
    aria-label={t('appearance.aria')}
    onPointerDown={onPointerDown}
    onPointerMove={onPointerMove}
    onPointerUp={onPointerUp}
    onPointerCancel={() => { dragRef.current = undefined; setDragging(false) }}
  >
    <div className={kind === 'image' ? `${css.stage} ${css.stageImage}` : css.stage}>
      {view.showCanvas && <canvas ref={canvasRef} className={css.canvas} aria-hidden="true" />}
      {view.showImage && imageUrl !== undefined && <img src={imageUrl} className={css.image} alt={t('appearance.aria')} draggable={false} />}
      {view.statusText !== '' && <p className={css.status} role="status">{view.statusText}</p>}
      {notice && (!status || isWaitingVoice(voice, status)) ? <span role="status" className={css.voiceStatus}>{notice}</span>
        : (status || (missing && !voice)) && <span role="status" className={caption ? css.caption : css.voiceStatus}>
          {caption || status || t('overlay.voiceDisabled')}
        </span>}
    </div>
    {view.showActions && <div className={css.actions} onPointerDown={(event) => { event.stopPropagation() }}>
      <button type="button" className={css.action} disabled={!pet && !source?.open} onClick={openTodos}>{t('overlay.todos')}</button>
      <button type="button" className={css.action} onClick={toggleVoice} title={t('overlay.voiceTitle')}>{t('overlay.voice')}</button>
      {voice?.toggleWake && <button type="button" className={css.action} aria-pressed={wake} onClick={voice.toggleWake}
        title={wake ? t('overlay.wakeOffTitle') : t('overlay.wakeOnTitle', { phrase })}>
        {wake ? t('overlay.wakeOff') : t('overlay.wakeOn')}
      </button>}
      {voice?.caption && <button type="button" className={css.action} aria-pressed={subtitles}
        title={subtitles ? t('overlay.subtitlesOffTitle') : t('overlay.subtitlesOnTitle')} onClick={() => { setSubtitles(value => !value) }}>{t('overlay.subtitles')}</button>}
      <button type="button" className={css.action} onClick={openAssistant}>{t('overlay.text')}</button>
      {pet && <button type="button" className={css.action} onClick={backToWorkbench}>{t('overlay.back')}</button>}
      {!pet && <button type="button" className={css.action} onClick={switchToPet}>{t('overlay.pet')}</button>}
      {!pet && <button type="button" className={css.action} onClick={() => { setHidden(true) }}>{t('overlay.hide')}</button>}
    </div>}
  </section>
}
