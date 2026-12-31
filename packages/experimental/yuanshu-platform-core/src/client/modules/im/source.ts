/** 通过工作台同源代理访问个人聊天，跟随员工令牌轮换，不调用模型或写入持久缓存。 */
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import { z } from 'zod'
import { sameRefreshedAccess } from '../../token-refresh.ts'
import type { Room, WindowState } from './model.ts'
import { mergePage } from './viewmodel.ts'

function installation() {
  const key = 'yuanshu-im-installation'
  const value = localStorage.getItem(key)
  if (value && z.string().uuid().safeParse(value).success) return value
  const device = randomUUID()
  localStorage.setItem(key, device)
  return device
}

const id = z.string().uuid()
const seq = z.number().int().nonnegative()
const room = z.object({ id, membership_id: id, name: z.string(), preview: z.string(), unread: seq,
  read_seq: seq, revision: seq, first_seq: seq })
const line = z.object({ message_id: id, seq, content: z.string(), sender_name: z.string(),
  recalled: z.boolean(), created_at: z.string(), file_name: z.string().optional() })
const page = z.object({ membership_id: id, next_seq: seq, version: seq, reset: z.boolean(),
  has_more: z.boolean(), items: z.array(line) })
const token = () => localStorage.getItem('workbench-client-token')
const tenant = () => localStorage.getItem('yuanshu-active-tenant')

interface ChatSource {
  list(signal: AbortSignal): Promise<Room[]>
  wait(signal: AbortSignal): Promise<{ changed: boolean; session_id: string }>
  sync(c: Room, state: WindowState | undefined, signal: AbortSignal): Promise<WindowState>
  older(c: Room, before: number, signal: AbortSignal): Promise<z.infer<typeof line>[]>
  send(c: Room, content: string, key: string, signal: AbortSignal): Promise<z.infer<typeof line>>
  read(c: Room, through: number, signal: AbortSignal): Promise<true>
}

/**
 * 每次挂载绑定当前员工和租户，允许宿主静默续期，账号变化时丢弃在途响应。
 * @returns 仅供当前员工和租户使用的聊天请求方法。
 */
export function createChatSource(): ChatSource {
  let access = token()
  const scope = tenant()
  function identity() {
    const now = token()
    if (!access || !now || !scope || scope !== tenant() || (now !== access && !sameRefreshedAccess(access, now))) {
      throw new Error('identity')
    }
    access = now
    return { authorization: 'Bearer ' + now, 'X-Active-Tenant': scope, 'content-type': 'application/json' }
  }
  async function call(path: string, signal: AbortSignal, method = 'GET', data?: object) {
    const res = await fetch('/yuanshu-api/api/v1/im/' + path, {
      headers: identity(), signal, method, cache: 'no-store', redirect: 'error',
      ...(data ? { body: JSON.stringify(data) } : {}),
    })
    if (!res.ok) throw new Error('unavailable')
    const value: unknown = await res.json()
    identity()
    signal.throwIfAborted()
    return z.object({ code: z.literal(200), data: z.unknown() }).parse(value).data
  }
  const base = (c: Room) => 'conversations/' + id.parse(c.id)
  return {
    list: async (signal: AbortSignal) => z.array(room).parse(await call('conversations', signal)),
    wait: async (signal: AbortSignal) => z.object({ changed: z.boolean(), session_id: z.string() })
      .parse(await call('changes', signal, 'POST', { client_type: 'dsh', device_id: installation() })),
    async sync(c: Room, state: WindowState | undefined, signal: AbortSignal): Promise<WindowState> {
      let current = state
      for (;;) {
        const result = page.parse(await call(base(c) + '/sync', signal, 'POST', {
          membership_id: c.membership_id, after_seq: current?.next, version: current?.version,
          cached_from: current?.items[0]?.seq,
        }))
        current = mergePage(c.membership_id, current, result)
        if (!result.has_more) return current
      }
    },
    async older(c: Room, before: number, signal: AbortSignal) {
      return z.array(line).parse(await call(base(c) + '/messages?before_seq=' + String(before), signal))
    },
    async send(c: Room, content: string, key: string, signal: AbortSignal) {
      return line.parse(await call(base(c) + '/messages', signal, 'POST', {
        membership_id: c.membership_id, client_msg_id: key, content,
      }))
    },
    async read(c: Room, through: number, signal: AbortSignal) {
      return z.literal(true).parse(await call(base(c) + '/read', signal, 'PUT', {
        membership_id: c.membership_id, seq: through,
      }))
    },
  }
}
