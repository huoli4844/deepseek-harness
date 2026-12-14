/** 工作区会话生命周期适配；仅使用 Harness 会话服务，不读取业务凭据或直接调用模型。 */
import type { Context } from '@deepseek-ai/cordis'
import type { SessionReference } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceId } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { AssistantActions } from './assistant-model.ts'
import type { SessionId } from '@deepseek-ai/dsh-session/types'

declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap {
    /** 航宇浮动问答独立持有原生会话引用。 */
    yuanshuHangyu: unknown
  }
}

/** 按工作区复用本插件会话，插件卸载时释放所有引用。 */
export function createAssistantActions(ctx: Context): AssistantActions {
  const references = new Map<SessionId, SessionReference>()
  const workspaceSessions = new Map<WorkspaceId, SessionId>()
  const lifecycle = new AbortController()
  ctx.effect(() => () => {
    lifecycle.abort()
    for (const reference of references.values()) reference.release()
    references.clear()
    workspaceSessions.clear()
  }, 'yuanshu-hangyu: assistant references')
  async function openSession(id: SessionId): Promise<SessionReference> {
    const existing = references.get(id)
    if (existing) { await existing.ready; return existing }
    lifecycle.signal.throwIfAborted()
    const reference = ctx.sessions.retain(id, { source: 'yuanshuHangyu', facets: { conversation: true } })
    try {
      await reference.ready
      lifecycle.signal.throwIfAborted()
    } catch (error) { reference.release(); throw error }
    references.set(id, reference)
    return reference
  }
  return { openSession, async openWorkspace(workspaceId, fresh) {
    lifecycle.signal.throwIfAborted()
    const previous = workspaceSessions.get(workspaceId)
    if (previous && !fresh) return openSession(previous)
    const id = await ctx.sessions.create({ workspaceId })
    const reference = await openSession(id)
    workspaceSessions.set(workspaceId, id)
    return reference
  } }
}
