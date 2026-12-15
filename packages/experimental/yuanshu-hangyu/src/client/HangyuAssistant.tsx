/** 航宇全页面浮动问答容器；负责展开、工作区切换及拖动，不读取文件或业务凭据。 */
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import type { PropsRuntime, PropsRenderSlots, PropsRenderFactories } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import { IconCloseOutlineRegular, IconNewChatOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { clampAssistant } from './assistant-model.ts'
import type { AssistantActions } from './assistant-model.ts'
import css from './hangyu-assistant.module.css'
import { AssistantWorkspaceNavigationContext } from './AssistantWorkspaceDock.tsx'
import { AssistantResizeHandles } from './AssistantResizeHandles.tsx'

type Props = Pick<PropsRuntime<'yuanshu.hangyu.assistant'>, 'useWorkspaces'> & PropsRenderSlots<'yuanshu.hangyu.conversation'> & PropsRenderFactories & AssistantActions

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** 默认通过右侧边缘唤出；嵌入模式由同源业务页签控制并贴合其内容区域。 */
export function HangyuAssistant({ useWorkspaces, openWorkspace, openSession, SessionProvider, renderSlot, renderFactorySlot }: Props) {
  const workspaces = useWorkspaces(value => value)
  const [open, setOpen] = useState(false)
  const [embedded, setEmbedded] = useState(false)
  const [edgeSuppressed, setEdgeSuppressed] = useState(false)
  const [selected, setSelected] = useState('')
  const [reference, setReference] = useState<SessionReference>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [position, setPosition] = useState(() => clampAssistant({ x: window.innerWidth - 464, y: 80 },
    { width: window.innerWidth, height: window.innerHeight }))
  const request = useRef(0)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const activeEmbeddedSource = useRef<MessageEventSource | null>(null)

  useEffect(() => {
    const resize = () => { setPosition(previous => clampAssistant(previous, { width: window.innerWidth, height: window.innerHeight })) }
    window.addEventListener('resize', resize)
    return () => { window.removeEventListener('resize', resize); request.current++ }
  }, [])

  useEffect(() => {
    const receive = (event: MessageEvent<unknown>) => {
      if (event.origin !== window.location.origin || !isRecord(event.data)) return
      if (event.source === document.querySelector<HTMLIFrameElement>('iframe[title="元枢智慧脑"]')?.contentWindow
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
        setEdgeSuppressed(event.data.enabled)
        if (event.data.enabled) {
          activeEmbeddedSource.current = null
          setEmbedded(false)
          setOpen(false)
        }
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
      if (request.current === generation) setError(cause instanceof Error ? cause.message : '无法打开工作区会话，请重试')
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
      if (request.current === generation) setError(cause instanceof Error ? cause.message : '无法打开会话，请重试')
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
    {!embedded && !edgeSuppressed && <button type="button" className={css.edgeSensor} onPointerEnter={() => { setOpen(true) }} onClick={() => { setOpen(true) }}
      aria-label="打开航宇智能问答" aria-expanded={open} />
    }<aside hidden={!open} className={`${css.panel}${embedded ? ` ${css.embedded}` : ''}`} role="dialog" aria-label="航宇智能问答" onKeyDown={(event) => {
      if (event.key === 'Escape' && !event.defaultPrevented) { event.stopPropagation(); setOpen(false) }
    }}
    style={{ left: position.x, top: position.y, width: position.width, height: position.height }}>
      <header className={css.header} onPointerDown={beginDrag} onPointerMove={moveDrag}
        onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
        tabIndex={embedded ? -1 : 0} aria-label={embedded ? undefined : '拖动问答窗口'} onKeyDown={(event) => {
          if (!event.key.startsWith('Arrow')) return
          event.preventDefault()
          setPosition(clampAssistant({ ...position, x: position.x + (event.key === 'ArrowRight' ? 16 : event.key === 'ArrowLeft' ? -16 : 0),
            y: position.y + (event.key === 'ArrowDown' ? 16 : event.key === 'ArrowUp' ? -16 : 0) },
          { width: window.innerWidth, height: window.innerHeight }))
        }}>
        <div className={css.title}><span className={css.indicator} /><strong>智能问答</strong><span className={css.badge}>元枢智慧脑</span></div>
        <div className={css.tools}>
          <button type="button" disabled={!selected || loading} onClick={() => { void selectWorkspace(selected, true).catch(() => undefined) }}
            aria-label="新对话" title="新对话"><IconNewChatOutlineRegular size={16} /></button>
          <button type="button" onClick={() => { setOpen(false) }} aria-label="关闭航宇智能问答" title="关闭问答窗口">
            <IconCloseOutlineRegular size={16} />
          </button>
        </div>
      </header>
      <div className={css.body}>
        {!reference && loading ? <p role="status" className={css.state}>正在连接…</p> : !reference && error ? <div className={css.state} role="alert">
          <p>{error}</p><button type="button" onClick={() => { void selectWorkspace(selected).catch(() => undefined) }}>重试</button>
        </div> : reference ? <AssistantWorkspaceNavigationContext.Provider value={navigation}><SessionProvider session={reference}>
          {renderSlot('yuanshu.hangyu.conversation', {})}
        </SessionProvider></AssistantWorkspaceNavigationContext.Provider> : <div className={css.welcome}>
          <span className={css.mark} aria-hidden="true">枢</span>
          <strong>有什么可以帮你？</strong>
          <p>订单、排期、成本，一起看清楚。</p>
          <div className={css.suggestions}>
            <span>HY-025 的交付风险在哪里？</span>
            <span>新订单安排在哪个工厂更合适？</span>
            <span>这个项目还有哪些成本没计入？</span>
          </div>
          {workspaces.state === 'error' ? <p role="alert">工作区列表加载失败，请检查连接</p> : workspaces.items.length === 0
            ? <p>请先添加工作区。</p> : <p className={css.hint}>选择工作区，开始对话</p>}
        </div>}
      </div>
      {!reference && <div className={css.initialWorkspace}>{renderFactorySlot('yuanshu.workspace-control', navigation)}</div>}
      <AssistantResizeHandles bounds={position} onResize={setPosition} />
    </aside>
  </>
}
