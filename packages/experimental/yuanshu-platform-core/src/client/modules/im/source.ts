/** 通过工作台同源代理访问个人聊天，跟随员工令牌轮换，不调用模型或写入持久缓存。 */
import { randomUUID } from '@deepseek-ai/dsh-util-crypto'
import { z } from 'zod'
import { sameRefreshedAccess } from '../../token-refresh.ts'
import type { ActionInput, ChatFile, ChatSession, ChatSettings, Line, MessageCategory, Person, PushTicket, Room, WindowState } from './model.ts'
import { mergePage } from './viewmodel.ts'

function installation() {
  const key = 'yuanshu-im-installation'
  const value = localStorage.getItem(key)
  if (value && z.string().uuid().safeParse(value).success) return value
  const device = randomUUID()
  localStorage.setItem(key, device)
  return device
}

function terminal() {
  return { client_type: 'dsh', device_id: installation() }
}

const id = z.string().uuid()
const seq = z.number().int().nonnegative()
const actor = z.number().int().positive()
const kind = z.enum(['direct', 'group', 'department'])
// 私聊与部门群没有群主，后台回 owner_id=0，不能用正整数口径。
const owner = z.number().int().nonnegative()
const room = z.object({ id, kind, name: z.string(), avatar: z.string(), notice: z.string(), owner_id: owner,
  admin: z.boolean(), membership_id: id, latest_seq: seq, first_seq: seq, read_seq: seq, revision: seq,
  pinned: z.boolean(), muted: z.boolean(), count: seq, mentioned: z.boolean(), unread: seq,
  preview: z.string(), updated_at: z.string() })
const line = z.object({ message_id: id, conversation_id: id, seq, sender_id: owner,
  sender_name: z.string(), sender_avatar: z.string(), created_at: z.string(), content: z.string(),
  recalled: z.boolean(), category: z.enum(['image', 'graph', 'document', 'audio', 'video', 'archive', 'other']).optional(),
  file_name: z.string().optional(), file_size: z.number().int().nonnegative().optional(),
  media_type: z.string().optional(),
  reply_to_message_id: id.optional(), reply_content: z.string().optional() })
const page = z.object({ membership_id: id, next_seq: seq, version: seq, reset: z.boolean(),
  skipped_seq_count: seq.optional(), server_time: z.string().datetime({ offset: true }).optional(),
  latest_seq: seq.optional(), has_more: z.boolean(), items: z.array(line) })
const person = z.object({ id: actor, name: z.string(), avatar: z.string(), department: z.string(),
  position: z.string(), admin: z.boolean() })
const chatFile = z.object({ message_id: id, conversation_id: id, seq, sender_id: owner,
  sender_name: z.string(), sender_avatar: z.string(), created_at: z.string(), content: z.string(),
  recalled: z.boolean(), category: z.enum(['image', 'graph', 'document', 'audio', 'video', 'archive', 'other']),
  file_name: z.string(), file_size: z.number().int().nonnegative(), media_type: z.string() })
const filePage = z.object({ items: z.array(chatFile), next_before_seq: seq.nullable().optional() })
const settings = z.object({ enabled: z.boolean(), admin: z.boolean(), user_id: actor })
const session = z.object({ session_id: z.string(), client_type: z.enum(['pc', 'android', 'ios', 'harmony', 'h5', 'dsh']),
  last_seen: z.string() })
const token = () => localStorage.getItem('workbench-client-token')
const tenant = () => localStorage.getItem('yuanshu-active-tenant')

/** 聊天数据源契约；容器通过该接口注入，测试可替换为内存实现。 */
export interface ChatSource {
  settings(signal: AbortSignal): Promise<ChatSettings>
  setChatEnabled(enabled: boolean, signal: AbortSignal): Promise<true>
  list(signal: AbortSignal): Promise<Room[]>
  wait(signal: AbortSignal): Promise<{ changed: boolean; session_id: string }>
  /** 签发一次性推送握手票据；票据即凭据，每次握手现签且不复用。 */
  ticket(signal: AbortSignal): Promise<PushTicket>
  sync(c: Room, state: WindowState | undefined, signal: AbortSignal): Promise<WindowState>
  older(c: Room, before: number, signal: AbortSignal): Promise<readonly Line[]>
  send(c: Room, content: string, key: string, replyTo: string, mentions: readonly number[], signal: AbortSignal): Promise<Line>
  upload(c: Room, file: File, key: string, signal: AbortSignal): Promise<Line>
  download(c: Room, message: string, signal: AbortSignal): Promise<Blob>
  read(c: Room, through: number, signal: AbortSignal): Promise<true>
  recall(c: Room, message: string, signal: AbortSignal): Promise<true>
  members(c: Room, signal: AbortSignal): Promise<readonly Person[]>
  directory(signal: AbortSignal): Promise<readonly Person[]>
  openDirect(receiver: number, signal: AbortSignal): Promise<string>
  createGroup(name: string, members: readonly number[], key: string, signal: AbortSignal): Promise<string>
  act(c: Room, input: ActionInput, signal: AbortSignal): Promise<true>
  sessions(signal: AbortSignal): Promise<readonly ChatSession[]>
  /** 会话文件页签查询；next 为下一页游标，undefined 表示没有更多。 */
  files(c: Room, query: FileQuery, signal: AbortSignal): Promise<{ items: readonly ChatFile[]; next: number | undefined }>
}

/** 会话文件查询条件；category 缺省表示全部类别，before 缺省表示从最新一页开始。 */
export interface FileQuery {
  readonly q?: string
  readonly category?: MessageCategory
  readonly before?: number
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
  async function call(path: string, signal: AbortSignal, method = 'GET', data?: object, headers?: Record<string, string>) {
    const res = await fetch('/yuanshu-api/api/v1/im/' + path, {
      headers: { ...identity(), ...headers }, signal, method, cache: 'no-store', redirect: 'error',
      ...(data ? { body: JSON.stringify(data) } : {}),
    })
    if (!res.ok) throw new Error('unavailable')
    const value: unknown = await res.json()
    identity()
    signal.throwIfAborted()
    return z.object({ code: z.literal(200), data: z.unknown() }).parse(value).data
  }
  async function raw(path: string, body: BodyInit, signal: AbortSignal): Promise<unknown> {
    // multipart 由浏览器自动生成 boundary，必须去掉手工 content-type。
    const { 'content-type': _drop, ...base } = identity()
    const res = await fetch('/yuanshu-api/api/v1/im/' + path, { headers: base, signal, method: 'POST', body, cache: 'no-store' })
    if (!res.ok) throw new Error('unavailable')
    const value: unknown = await res.json()
    identity()
    signal.throwIfAborted()
    return z.object({ code: z.literal(200), data: z.unknown() }).parse(value).data
  }
  const base = (c: Room) => 'conversations/' + id.parse(c.id)
  return {
    settings: async (signal: AbortSignal) => settings.parse(await call('settings', signal)),
    setChatEnabled: async (enabled: boolean, signal: AbortSignal) =>
      z.literal(true).parse(await call('settings', signal, 'PUT', { enabled })),
    list: async (signal: AbortSignal) => z.array(room).parse(await call('conversations', signal)),
    wait: async (signal: AbortSignal) => z.object({ changed: z.boolean(), session_id: z.string() })
      .parse(await call('changes', signal, 'POST', terminal())),
    ticket: async (signal: AbortSignal) => z.object({ ticket: z.string(), session_id: z.string() })
      .parse(await call('ws-ticket', signal, 'POST', terminal())),
    async sync(c: Room, state: WindowState | undefined, signal: AbortSignal): Promise<WindowState> {
      if (state && state.membership !== c.membership_id) throw new Error('membership')
      let current = state
      for (;;) {
        const result = page.parse(await call(base(c) + '/sync', signal, 'POST', {
          membership_id: c.membership_id, after_seq: current?.next, version: current?.version,
          cached_from: current?.items[0]?.seq,
        }))
        if (result.items.some(row => row.conversation_id !== c.id)) throw new Error('visibility')
        const merged = mergePage(c.membership_id, current, result, c.first_seq)
        current = { ...merged, clockOffset: result.server_time ? Date.parse(result.server_time) - Date.now() : 0 }
        if (!result.has_more) return current
      }
    },
    async older(c, before, signal) {
      const items = z.array(line).parse(await call(base(c) + '/messages?before_seq=' + String(before), signal))
      let last = c.first_seq - 1
      for (const row of items) {
        if (row.conversation_id !== c.id || row.seq <= last || row.seq >= before) throw new Error('history')
        last = row.seq
      }
      return items
    },
    send: async (c: Room, content: string, key: string, replyTo: string, mentions: readonly number[], signal: AbortSignal) =>
      line.parse(await call(base(c) + '/messages', signal, 'POST', {
        membership_id: c.membership_id, client_msg_id: key, content,
        ...(replyTo !== '' && { reply_to_message_id: replyTo }),
        ...(mentions.length > 0 && { mentions }),
      })),
    upload: async (c: Room, file: File, key: string, signal: AbortSignal) => {
      const form = new FormData()
      form.set('client_msg_id', key)
      form.set('membership_id', c.membership_id)
      form.set('file', file)
      return line.parse(await raw(base(c) + '/files', form, signal))
    },
    download: async (c: Room, message: string, signal: AbortSignal) => {
      const res = await fetch('/yuanshu-api/api/v1/im/' + base(c) + '/messages/' + id.parse(message) + '/file', {
        headers: identity(), signal, cache: 'no-store', redirect: 'error',
      })
      if (!res.ok) throw new Error('unavailable')
      identity()
      signal.throwIfAborted()
      return res.blob()
    },
    read: async (c: Room, through: number, signal: AbortSignal) =>
      z.literal(true).parse(await call(base(c) + '/read', signal, 'PUT', {
        membership_id: c.membership_id, seq: through,
      })),
    recall: async (c: Room, message: string, signal: AbortSignal) =>
      z.literal(true).parse(await call(base(c) + '/messages/' + id.parse(message) + '/recall', signal, 'POST')),
    members: async (c: Room, signal: AbortSignal) =>
      z.array(person).parse(await call(base(c) + '/members', signal)),
    directory: async (signal: AbortSignal) => z.array(person).parse(await call('directory', signal)),
    openDirect: async (receiver: number, signal: AbortSignal) =>
      z.string().uuid().parse(await call('direct', signal, 'POST', { receiver_id: receiver })),
    createGroup: async (name: string, members: readonly number[], key: string, signal: AbortSignal) =>
      z.string().uuid().parse(await call('groups', signal, 'POST', { name, members, request_key: key })),
    act: async (c: Room, input: ActionInput, signal: AbortSignal) =>
      z.literal(true).parse(await call(base(c) + '/actions', signal, 'POST', input)),
    sessions: async (signal: AbortSignal) => z.array(session).parse(await call('sessions', signal)),
    files: async (c: Room, query: FileQuery, signal: AbortSignal) => {
      const search = new URLSearchParams()
      if (query.q !== undefined && query.q !== '') search.set('q', query.q)
      if (query.category !== undefined) search.set('category', query.category)
      if (query.before !== undefined) search.set('before_seq', String(query.before))
      const suffix = search.size === 0 ? '' : '?' + search.toString()
      const result = filePage.parse(await call(base(c) + '/files' + suffix, signal))
      const next = result.next_before_seq
      // 游标回到 0 说明已到会话开头，等价于没有更多。
      return { items: result.items, next: next !== undefined && next !== null && next > 0 ? next : undefined }
    },
  }
}
