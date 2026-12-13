/** 独立问答浮窗容器：按主面板可见性编排授权会话、工作区与几何，不访问后台 API。 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { PropsRuntime, PropsRenderFactories, PropsRenderSlots } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { IconCloseOutlineRegular, Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { AssistantWorkspaceProvider, FloatingAssistantHandles, RailWorkspaceTree, useFloatingAssistant,
  workbenchChinese, type AssistantService, type WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './assistant.module.css'

const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>((text, [name, value]) =>
  text.replaceAll(`{${name}}`, String(value)), String(workbenchChinese[key]))
type Props = PropsRuntime<'shell.overlay'> & PropsRenderFactories & PropsRenderSlots<'yuanshu.ai.conversation'> & {
  readonly service: AssistantService
}
/** 仅响应数字人或业务插件的显式请求；不再显示旧的 AI 悬浮入口。 */
export function AssistantOverlay({ service, useWorkspaces, SessionProvider, renderSlot, renderFactorySlot }: Props) {
  const workspaces = useWorkspaces(value => value)
  const request = useSyncExternalStore(service.subscribe, service.getSnapshot)
  const identity = useSyncExternalStore(service.identity.subscribe, service.identity.getSnapshot)
  const [open, setOpen] = useState(false)
  const [reference, setReference] = useState<SessionReference>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string>()
  const generation = useRef(0)
  const geometry = useFloatingAssistant(open)
  const [selection, setSelection] = useState<SessionReference>()
  const effective = selection ?? reference
  useEffect(() => () => { generation.current++ }, [])
  useEffect(() => {
    generation.current++; setOpen(false); setReference(undefined); setSelection(undefined); setError(undefined); setLoading(false)
  }, [identity])
  const load = useCallback(async (role = 'project', prompt?: string) => {
    const id = ++generation.current
    setLoading(true); setError(undefined)
    try {
      const result = await service.openSession(role, prompt)
      if (generation.current === id) { setReference(result); setSelection(undefined) }
    } catch (cause) {
      if (generation.current === id) setError(cause instanceof Error ? cause.message : '智能问答暂时无法连接，请重试')
    } finally { if (generation.current === id) setLoading(false) }
  }, [service])
  const close = useCallback(() => { setOpen(false) }, [])
  const retry = useCallback(() => { void load() }, [load])
  useEffect(() => {
    if (!request || !service.consumeRequest(request.revision)) return
    setOpen(true); void load(request.role, request.prompt)
  }, [request, load, service])
  const selectSession = useCallback(async (id: SessionId) => {
    const next = await service.openExisting(id)
    generation.current++; setSelection(next); setLoading(false); setError(undefined)
  }, [service])
  const createSession = useCallback(async (id: WorkspaceId) => {
    const next = await service.createSession(id)
    generation.current++; setSelection(next); setLoading(false); setError(undefined)
  }, [service])
  // 数字人等全局入口随时唤起问答，不再要求业务面板处于选中态。
  return <>
    {open && <aside className={css.window} aria-label="智能问答" style={geometry.style}>
      <FloatingAssistantHandles onResize={geometry.resize} onKeyboardResize={geometry.keyboardResize} />
      <header className={css.header} onPointerDown={geometry.drag}>
        <strong>智能问答</strong>
        <button type="button" className={css.close} aria-label="收起智能问答" onClick={close}><IconCloseOutlineRegular size={16} /></button>
      </header>
      <div className={css.body}>
        {loading ? <p role="status">正在连接智能问答…</p>
          : error ? <div role="alert"><p>{error}</p><Button onClick={retry}>重试连接</Button></div>
            : effective && <AssistantWorkspaceProvider control={<RailWorkspaceTree t={t} workspaces={workspaces}
              currentSessionId={effective.sessionId} openSession={selectSession} createSession={createSession}
              renderFactorySlot={renderFactorySlot} />}>
              <SessionProvider session={effective}>{renderSlot('yuanshu.ai.conversation', {})}</SessionProvider>
            </AssistantWorkspaceProvider>}
      </div>
    </aside>}
  </>
}
