/** 航宇全页面浮动问答容器；负责展开、工作区切换及拖动，不读取文件或业务凭据。 */
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { PropsRuntime, PropsRenderSlots, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import { IconNewChatOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { clampAssistant } from './assistant-model.ts'
import type { AssistantActions } from './assistant-model.ts'
import css from './hangyu-assistant.module.css'
import { AssistantWorkspaceNavigationContext } from './AssistantWorkspaceDock.tsx'
import { AssistantResizeHandles } from './AssistantResizeHandles.tsx'
import { useHangyuSessionBinding } from './session-binding.ts'

type Props = Pick<PropsRuntime<'yuanshu.hangyu.assistant'>, 'useWorkspaces'> & PropsRenderSlots<'yuanshu.hangyu.conversation'> & PropsRenderFactories & AssistantActions

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** 仅由同源业务页签唤出：经营、产能、质量和设备页嵌入页签区域，能源与安全页固定在右侧；默认对话不显示，也不提供边缘唤出。 */
export function HangyuAssistant({ useWorkspaces, openWorkspace, openSession, SessionProvider, renderSlot, renderFactorySlot }: Props) {
  const t = useLocaleText()
  const workspaces = useWorkspaces(value => value)
  const [open, setOpen] = useState(false)
  const [embedded, setEmbedded] = useState(false)
  const [selected, setSelected] = useState('')
  const [reference, setReference] = useState<SessionReference>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [position, setPosition] = useState(() => clampAssistant({ x: window.innerWidth - 464, y: 80 },
    { width: window.innerWidth, height: window.innerHeight }))
  const request = useRef(0)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const activeEmbeddedSource = useRef<MessageEventSource | null>(null)

  useHangyuSessionBinding(reference?.sessionId, open && !loading)

  useEffect(() => {
    const resize = () => {
      // 嵌入业务页时位置和尺寸由业务页栏位决定，窗口拖动/缩放不单独改动浮窗。
      if (embedded) return
      setPosition(previous => clampAssistant(previous, { width: window.innerWidth, height: window.innerHeight }))
    }
    window.addEventListener('resize', resize)
    return () => { window.removeEventListener('resize', resize) }
  }, [embedded])
  useEffect(() => () => { request.current++ }, [])

  useEffect(() => {
    const receive = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin || !isRecord(event.data)) return
      if (event.source === document.querySelector<HTMLIFrameElement>('iframe[data-hangyu-brain], iframe[title="元枢智慧脑"]')?.contentWindow
        && (event.data.type === 'yuanshu-hangyu-open-chat' || event.data.type === 'yuanshu-hangyu-anomaly-start')) {
        activeEmbeddedSource.current = null
        setEmbedded(false)
        setOpen(true)
        return
      }
      const frame = Array.from(document.querySelectorAll<HTMLIFrameElement>('iframe[data-hangyu-business-page]'))
        .find(candidate => candidate.contentWindow === event.source)
      if (event.data.type !== 'yuanshu-hangyu-assistant-embed') return
      if (event.data.action === 'mode') {
        if (event.source !== window || typeof event.data.enabled !== 'boolean') return
        // 业务页签挂载或卸载时都收起面板：问答只出现在业务页签内部，离开后默认对话不残留浮窗。
        activeEmbeddedSource.current = null
        setEmbedded(false)
        setOpen(false)
        return
      }
      if (event.data.action === 'close') {
        if (event.source === activeEmbeddedSource.current) {
          activeEmbeddedSource.current = null
          setEmbedded(false)
          setOpen(false)
        }
        return
      }
      if (!frame) return
      if (event.data.action !== 'open' || !isRecord(event.data.rect)) return
      if (frame.clientWidth === 0 || frame.clientHeight === 0) return
      const rect = event.data.rect
      if (typeof rect.x !== 'number' || !Number.isFinite(rect.x) || typeof rect.y !== 'number' || !Number.isFinite(rect.y)
        || typeof rect.width !== 'number' || !Number.isFinite(rect.width) || rect.width <= 0
        || typeof rect.height !== 'number' || !Number.isFinite(rect.height) || rect.height <= 0) return
      const frameRect = frame.getBoundingClientRect()
      const scaleX = frameRect.width / frame.clientWidth, scaleY = frameRect.height / frame.clientHeight
      const width = Math.min(rect.width * scaleX, Math.max(1, window.innerWidth - 16))
      const height = Math.min(rect.height * scaleY, Math.max(1, window.innerHeight - 32))
      setPosition({ x: Math.max(8, Math.min(frameRect.left + rect.x * scaleX, window.innerWidth - width - 8)),
        y: Math.max(24, Math.min(frameRect.top + rect.y * scaleY, window.innerHeight - height - 8)), width, height })
      activeEmbeddedSource.current = event.source
      setEmbedded(true)
      setOpen(true)
    }
    window.addEventListener('message', receive)
    return () => { window.removeEventListener('message', receive) }
  }, [])

  async function selectWorkspace(id: string, fresh = false) {
    const workspace = workspaces.items.find(item => item.workspaceId === id)
    if (!workspace) return
    const generation = ++request.current
    setSelected(id); setLoading(true); setError('')
    try {
      const next = await openWorkspace(workspace.workspaceId, fresh)
      if (request.current === generation) setReference(next)
    } catch (cause) {
      if (request.current === generation) setError(cause instanceof Error ? cause.message : t('assistant.openWorkspaceError'))
      throw cause
    } finally { if (request.current === generation) setLoading(false) }
  }

  async function selectSession(id: SessionId): Promise<void> {
    const generation = ++request.current
    setLoading(true); setError('')
    try {
      const next = await openSession(id)
      if (request.current !== generation) return
      setReference(next)
      setSelected(workspaces.items.find(item => item.sessionIds.includes(id))?.workspaceId ?? '')
    } catch (cause) {
      if (request.current === generation) setError(cause instanceof Error ? cause.message : t('assistant.openSessionError'))
      throw cause
    } finally { if (request.current === generation) setLoading(false) }
  }
  const navigation = { currentSessionId: reference?.sessionId, openSession: selectSession,
    createSession: async (id: WorkspaceId) => { await selectWorkspace(id, true) } }

  function beginDrag(event: PointerEvent<HTMLElement>) {
    if (embedded || (event.target instanceof Element && event.target.closest('button,select'))) return
    drag.current = { id: event.pointerId, x: event.clientX - position.x, y: event.clientY - position.y }
    event.currentTarget.setPointerCapture(event.pointerId)
    event.preventDefault()
  }
  function moveDrag(event: PointerEvent<HTMLElement>) {
    if (drag.current?.id !== event.pointerId) return
    setPosition(clampAssistant({ ...position, x: event.clientX - drag.current.x, y: event.clientY - drag.current.y },
      { width: window.innerWidth, height: window.innerHeight }))
  }
  return <>
    <aside hidden={!open} className={`${css.panel}${embedded ? ` ${css.embedded}` : ''}`} role="dialog" aria-label={t('assistant.aria')} onKeyDown={(event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) { event.stopPropagation(); setOpen(false) }
    }}
    style={{ left: position.x, top: position.y, width: position.width, height: position.height }}>
      <header className={css.header} onPointerDown={beginDrag} onPointerMove={moveDrag}
        onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
        tabIndex={embedded ? -1 : 0} aria-label={embedded ? undefined : t('assistant.drag')} onKeyDown={(event) => {
          if (!event.key.startsWith('Arrow')) return
          event.preventDefault()
          setPosition(clampAssistant({ ...position, x: position.x + (event.key === 'ArrowRight' ? 16 : event.key === 'ArrowLeft' ? -16 : 0),
            y: position.y + (event.key === 'ArrowDown' ? 16 : event.key === 'ArrowUp' ? -16 : 0) },
          { width: window.innerWidth, height: window.innerHeight }))
        }}>
        <div className={css.title}><span className={css.indicator} /><strong>{t('assistant.title')}</strong></div>
        <div className={css.tools}>
          <button type="button" disabled={!selected || loading} onClick={() => { void selectWorkspace(selected, true).catch(() => undefined) }}
            aria-label={t('assistant.newChat')} title={t('assistant.newChat')}><IconNewChatOutlineRegular size={16} /></button>
        </div>
      </header>
      <div className={css.body}>
        {!reference && loading ? <p role="status" className={css.state}>{t('assistant.connecting')}</p> : !reference && error ? <div className={css.state} role="alert">
          <p>{error}</p><button type="button" onClick={() => { void selectWorkspace(selected).catch(() => undefined) }}>{t('assistant.retry')}</button>
        </div> : reference ? <AssistantWorkspaceNavigationContext.Provider value={navigation}><SessionProvider session={reference}>
          {renderSlot('yuanshu.hangyu.conversation', {})}
        </SessionProvider></AssistantWorkspaceNavigationContext.Provider> : <div className={css.welcome}>
          <span className={css.mark} aria-hidden="true">{t('assistant.mark')}</span>
          <strong>{t('assistant.welcomeTitle')}</strong>
          <p>{t('assistant.welcomeSubtitle')}</p>
          <div className={css.suggestions}>
            <span>{t('assistant.suggestion1')}</span>
            <span>{t('assistant.suggestion2')}</span>
            <span>{t('assistant.suggestion3')}</span>
          </div>
          {workspaces.state === 'error' ? <p role="alert">{t('assistant.workspacesError')}</p> : workspaces.items.length === 0
            ? <p>{t('assistant.noWorkspace')}</p> : <p className={css.hint}>{t('assistant.selectWorkspace')}</p>}
        </div>}
      </div>
      {!reference && <div className={css.initialWorkspace}>{renderFactorySlot('yuanshu.workspace-control', navigation)}</div>}
      <AssistantResizeHandles bounds={position} onResize={setPosition} />
    </aside>
  </>
}
