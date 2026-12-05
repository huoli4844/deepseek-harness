/** 后台对话同步数据层：按服务端版本保存会话元数据与净化后的对话文件，不依赖界面。 */
import type { ConversationEntry } from './model.ts'
import { SESSION_FORMAT_VERSION } from '@deepseek-ai/dsh-session'

interface Credential { readonly authorization: string; readonly tenant: string }
interface BlobState { readonly kind: string; readonly path: string; readonly version: number }
interface SessionState { readonly client_session_id: string; readonly version: number; readonly blobs: readonly BlobState[] }
const PATH = 'conversation.json'

function object(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

/** 后台响应错误，保留 HTTP 状态供路由返回。 */
export class ConversationSyncError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

async function call(api: string, credential: Credential, path: string, init: RequestInit = {}): Promise<unknown> {
  const headers = new Headers(init.headers)
  headers.set('authorization', credential.authorization)
  headers.set('X-Active-Tenant', credential.tenant)
  const response = await fetch(new URL(path, api), { ...init, redirect: 'error', signal: AbortSignal.timeout(30_000),
    headers,
  })
  const body: unknown = await response.json().catch(() => undefined)
  const row = object(body)
  if (!response.ok || row?.code !== 200) {
    throw new ConversationSyncError(response.ok ? 502 : response.status,
      typeof row?.message === 'string' ? row.message : '后台对话同步失败')
  }
  return row.data
}

async function state(api: string, credential: Credential, id: string): Promise<SessionState | undefined> {
  const data = object(await call(api, credential, '/api/v1/apps/deepseek-harness/sync/snapshot'))
  const sessions = data?.sessions
  if (!Array.isArray(sessions)) throw new ConversationSyncError(502, '后台会话快照格式不正确')
  const session = sessions.map(object).find(item => item?.client_session_id === id)
  if (!session) return undefined
  if (typeof session.version !== 'number' || !Array.isArray(session.blobs)) {
    throw new ConversationSyncError(502, '后台会话版本信息不完整')
  }
  return { client_session_id: id, version: session.version,
    blobs: session.blobs.map(object).filter((item): item is Record<string, unknown> => item !== undefined)
      .filter((item): item is Record<string, unknown> & BlobState => typeof item.kind === 'string'
        && typeof item.path === 'string' && typeof item.version === 'number'),
  }
}

/** 将固定结构的用户输入和助手回复保存为会话日志 Blob。 */
export async function saveConversation(api: string, credential: Credential, id: string,
  entries: readonly ConversationEntry[], workspaceId?: string): Promise<void> {
  if (!entries.length) return
  const base = `/api/v1/apps/deepseek-harness/sync/sessions/${encodeURIComponent(id)}`
  const current = await state(api, credential, id)
  const title = entries.find(item => item.role === 'user')?.text.slice(0, 100) ?? ''
  const saveMeta = (version: number): Promise<unknown> => call(api, credential, `${base}/meta`, {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_workspace_id: workspaceId ?? null, title, session_format_version: SESSION_FORMAT_VERSION,
      status: 'active', last_message_at: entries.at(-1)?.time, version }),
  })
  try { await saveMeta(current?.version ?? 0) }
  catch (error) {
    if (!(error instanceof ConversationSyncError) || error.status !== 409) throw error
    await saveMeta((await state(api, credential, id))?.version ?? 0)
  }
  const upload = async (version: number): Promise<void> => {
    await call(api, credential, `${base}/blobs/session_log/${PATH}`, { method: 'PUT',
      headers: { 'content-type': 'application/octet-stream', 'If-Match': String(version) },
      body: JSON.stringify({ format: 'yuanshu-conversation-v1', messages: entries }),
    })
  }
  const version = current?.blobs.find(item => item.kind === 'session_log' && item.path === PATH)?.version ?? 0
  try { await upload(version) }
  catch (error) {
    if (!(error instanceof ConversationSyncError) || error.status !== 409) throw error
    const latest = await state(api, credential, id)
    await upload(latest?.blobs.find(item => item.kind === 'session_log' && item.path === PATH)?.version ?? 0)
  }
}
