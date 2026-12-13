/** 工作台对话同步路由：只接受净化后的角色与文本，并用员工令牌转发后台。 */
import type { Context } from '@deepseek-ai/cordis'
import type { ConversationEntry } from './model.ts'
import { ConversationSyncError, saveConversation } from './source.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu

function entry(value: unknown): value is ConversationEntry {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const item = value as Record<string, unknown>
  return (item.role === 'user' || item.role === 'assistant')
    && typeof item.text === 'string' && item.text.length > 0 && item.text.length <= 100_000
    && typeof item.time === 'string' && Number.isFinite(Date.parse(item.time))
    && Object.keys(item).every(key => key === 'role' || key === 'text' || key === 'time')
}

/** 注册本人会话记录写入入口。 */
export function registerConversationSyncRoutes(scope: Context, api: string): void {
  scope.effect(() => scope.webServer.register({ kind: 'prefix', path: '/yuanshu-workbench/conversation-sync',
    auth: 'required', async handler(req, res) {
      const send = (status: number, message: string): void => {
        res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
        res.end(JSON.stringify({ message }))
      }
      const authorization = req.headers.authorization, tenant = req.headers['x-active-tenant']
      if (req.method !== 'PUT' || req.headers['sec-fetch-site'] !== 'same-origin'
        || typeof authorization !== 'string' || !/^Bearer [^\s]+$/u.test(authorization)
        || typeof tenant !== 'string' || !tenant) { send(403, '对话同步请求无效'); return }
      try {
        const chunks: Buffer[] = []
        let bytes = 0
        for await (const chunk of req) {
          const next = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
          bytes += next.length
          if (bytes > 30 * 1024 * 1024) { send(413, '对话记录超过上传限制'); return }
          chunks.push(next)
        }
        const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        const data = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
          ? parsed as Record<string, unknown> : undefined
        const id = data?.session_id, workspaceId = data?.workspace_id, messages = data?.messages
        if (typeof id !== 'string' || !UUID.test(id) || (workspaceId !== undefined && (typeof workspaceId !== 'string' || !UUID.test(workspaceId)))
          || !Array.isArray(messages) || !messages.length || messages.length > 20_000 || !messages.every(entry)
          || Object.keys(data ?? {}).some(key => !['session_id', 'workspace_id', 'messages'].includes(key))) {
          send(400, '会话记录格式不正确'); return
        }
        await saveConversation(api, { authorization, tenant }, id, messages, workspaceId)
        send(200, '已同步')
      } catch (error) {
        if (error instanceof ConversationSyncError) { send(error.status, error.message); return }
        scope.logger.warn(`yuanshu: conversation sync failed: ${error instanceof Error ? error.message : String(error)}`)
        send(502, '对话同步失败')
      }
    },
  }), 'yuanshu: conversation sync routes')
}
