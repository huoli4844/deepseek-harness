/** 对话同步客户端数据层：读取已提交事件，向同源代理发送净化后的记录；不依赖 React。 */
import type { SessionRemote } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionWireEvent } from '@deepseek-ai/dsh-api-session-controller/types'
import { conversationEntries, shouldSyncConversationEvent } from './conversation-sync-model.ts'
import { sameRefreshedAccess } from './token-refresh.ts'

/** 从 DSH 历史分页读取完整事件，避免只上传当前界面窗口的局部对话。 */
export async function readConversationEvents(remote: SessionRemote, sessionId: SessionId,
  signal: AbortSignal): Promise<readonly SessionWireEvent[]> {
  const events: SessionWireEvent[] = []
  let beforeSeq: number | undefined
  for (let page = 0; page < 40; page++) {
    const result = await remote.events({ address: { kind: 'session', sessionId },
      maxMessages: 500, ...(beforeSeq === undefined ? {} : { beforeSeq }) }, signal)
    if (!result.ok) throw new Error('无法读取完整对话记录')
    const records = result.value.records
    events.unshift(...records.map(item => item.event))
    if (!result.value.hasMore) return events
    const first = records[0]?.event.seq
    if (first === undefined || first === beforeSeq) throw new Error('对话历史分页无进展')
    beforeSeq = first
  }
  throw new Error('对话记录超过同步上限')
}

/** 上传最小角色文本记录；登录账号或租户变化时中止。 */
export async function syncConversation(remote: SessionRemote, sessionId: SessionId,
  workspaceId: string | undefined, signal: AbortSignal, request = fetch,
  previous?: string): Promise<string | undefined> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) return previous
  const events = await readConversationEvents(remote, sessionId, signal)
  const messages = conversationEntries(events)
  if (!messages.length) return previous
  const signature = JSON.stringify(messages)
  if (signature === previous) return previous
  signal.throwIfAborted()
  if (!sameRefreshedAccess(token, localStorage.getItem('workbench-client-token'))
    || tenant !== localStorage.getItem('yuanshu-active-tenant')) return previous
  const response = await request('/yuanshu-workbench/conversation-sync', {
    method: 'PUT', credentials: 'same-origin', signal,
    headers: { authorization: `Bearer ${localStorage.getItem('workbench-client-token')}`,
      'X-Active-Tenant': tenant, 'content-type': 'application/json' },
    body: JSON.stringify({ session_id: sessionId, ...(workspaceId ? { workspace_id: workspaceId } : {}), messages }),
  })
  if (!response.ok) throw new Error(`对话记录同步失败（${response.status}）`)
  return signature
}

/** 监听人工输入和轮次结束事件；启动时补传已有记录，退出工作台后释放订阅。 */
export function watchConversation(remote: SessionRemote, sessionId: SessionId,
  workspaceId: () => string | undefined, signal: AbortSignal): void {
  let pending = Promise.resolve()
  let lastSynced: string | undefined
  const queue = (): void => {
    pending = pending.catch(() => {}).then(async () => {
      lastSynced = await syncConversation(remote, sessionId, workspaceId(), signal, fetch, lastSynced)
    })
    void pending.catch((error: unknown) => {
      if (!signal.aborted) console.warn('yuanshu: conversation sync failed', error)
    })
  }
  void (async () => {
    while (!signal.aborted) {
      try {
        const stream = remote.observeEvent({ address: { kind: 'session', sessionId } }, signal)
        let started = false
        for await (const frame of stream) {
          if (!started) { started = true; queue() }
          if (frame.type === 'event' && shouldSyncConversationEvent(frame.event)) queue()
        }
      } catch (error) {
        console.warn('yuanshu: conversation event subscription failed', error)
      }
      await new Promise(resolve => setTimeout(resolve, 3000))
    }
  })()
}
