/** 工作依据插件：只读取已绑定账号的会话正文和工具结果，不读取系统提示、思维过程或任意文件。 */
import type { Context } from '@deepseek-ai/cordis'
import type { Session } from '@deepseek-ai/dsh-session'
import { appendPluginRecord, pluginRecordOf } from '@deepseek-ai/dsh-session-store'
import type { SessionEvent } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-session-persistence-sqlite'
import { beijingDay, field, type DailyIdentity, type WorkEvidence } from '../../business-forms/model.ts'

declare module '@deepseek-ai/dsh-session/types' {
  interface PluginRecordMap {
    /** 企业账号归属；只由宿主在空白、非派生会话中写入。 */
    'plugin:yuanshu-workbench/account-owner': { readonly user: number; readonly tenant: number }
  }
}

/**
 * 核对日报的账号归属，不比较写入权限。
 * @param left - 原会话的员工身份。
 * @param right - 当前登录身份。
 * @returns 租户和员工标识是否均相同。
 */
export function sameOwner(left: DailyIdentity, right: DailyIdentity): boolean {
  return left.user === right.user && left.tenant === right.tenant
}

/**
 * 同时读取新旧插件名下的归属记录，保留重复项供调用方拒绝歧义。
 * @param events - 按日志顺序排列的会话事件。
 * @returns 尚未核实的员工与租户标识，调用方必须核对记录数和身份。
 */
export function recordedOwners(events: readonly SessionEvent[]): { user: unknown; tenant: unknown }[] {
  return events.flatMap((event) => {
    const record = pluginRecordOf(event)
    // 旧会话沿用原归属记录，避免插件更名后丢失账号边界。
    if (record?.type !== 'plugin:yuanshu-workbench/account-owner'
      && record?.type !== 'plugin:client-yuanshu-workbench/account-owner') return []
    return [{ user: field(record.data, 'user'), tenant: field(record.data, 'tenant') }]
  })
}

/** 仅表示此会话必须另开；基础设施失败不应被误报为归属冲突。 */
export class SessionOwnershipError extends Error {
  /** 无归属但有历史内容的旧会话可建立不登记日报归属的只读查询租约。 */
  constructor(message: string, readonly queryable = false) { super(message) }
}

/** 把已验证的员工归属同步到本地 SQLite 会话库；未启用 SQLite 存储时跳过。 */
async function recordSessionOwner(ctx: Context, session: Session, identity: DailyIdentity): Promise<void> {
  await ctx.get('sessionPersistenceSqlite')?.setSessionOwner(session.id, { tenant: identity.tenant, user: identity.user })
}

/**
 * 对空白会话登记归属，已有绑定必须唯一且与当前身份一致。
 * @param ctx - 提供会话查询、刷盘及可选 SQLite 归属索引的宿主。
 * @param session - 不允许派生会话或已有交互但无归属的会话。
 * @param identity - 宿主已核实的员工和租户。
 * @throws SessionOwnershipError 会话不允许绑定或归属不匹配。
 */
export async function bindOwner(ctx: Context, session: Session, identity: DailyIdentity): Promise<void> {
  if (session.header.isSeeded || session.header.origin === 'subagent') throw new SessionOwnershipError('Derived sessions cannot bind enterprise accounts')
  const snapshot = await ctx.sessionQuery.readSession(session.id)
  const owners = recordedOwners(snapshot.events)
  if (owners.length !== 0) {
    if (owners.length !== 1 || owners[0]?.user !== identity.user || owners[0].tenant !== identity.tenant) throw new SessionOwnershipError('Account ownership mismatch')
    await recordSessionOwner(ctx, session, identity)
    return
  }
  if (snapshot.events.some(event => event.type === 'user/message' || event.type === 'turn/start')) {
    throw new SessionOwnershipError('Unowned nonblank session', true)
  }
  if (session.seq !== snapshot.events.length) throw new Error('Session changed during account binding')
  appendPluginRecord(session, 'plugin:yuanshu-workbench/account-owner', { user: identity.user, tenant: identity.tenant })
  await ctx.sessions.flush(session)
  await recordSessionOwner(ctx, session, identity)
}

function visibleText(event: SessionEvent): string {
  const message = event.type === 'user/message' ? event.data
    : event.type === 'assistant/message' || event.type === 'tool/result' ? event.data.message : undefined
  const content = field(message, 'content')
  if (!Array.isArray(content)) return ''
  return content.flatMap(item => field(item, 'type') === 'text' && typeof field(item, 'text') === 'string' ? [String(field(item, 'text'))] : [])
    .join('\n')
    .replace(/Bearer\s+[a-z0-9._~+\/-]+=*/giu, 'Bearer [REDACTED]')
    .replace(/((?:access_token|refresh_token|api[_-]?key|password|secret)["']?\s*[:=]\s*["']?)[^\s,"'}]+/giu, '$1[REDACTED]')
}

function sessionEvidence(id: string, events: readonly SessionEvent[], from: number, to: number): WorkEvidence[] {
  const calls = new Map<string, string>()
  const evidence: WorkEvidence[] = []
  for (const event of events) {
    if (event.time > to) continue
    if (event.type === 'tool/call') {
      calls.set(event.data.callId, event.data.name)
      continue
    }
    if (event.time < from) continue
    if (event.type === 'user/message' && event.data.source.kind !== 'user') continue
    if (event.type !== 'user/message' && event.type !== 'assistant/message' && event.type !== 'tool/result') continue
    const tool = event.type === 'tool/result' ? calls.get(event.data.message.toolCallId) : undefined
    // 日报整理本身的结果不能再次被卷入下一次整理。
    if (tool?.startsWith('work_evidence_') || tool?.startsWith('work_records_')) continue
    const text = visibleText(event)
    if (!text && tool === undefined) continue
    evidence.push({ session_id: id, seq: event.seq, kind: event.type, time: new Date(event.time).toISOString(),
      ...(tool === undefined ? {} : { tool }),
      outcome: event.type === 'tool/result' ? event.data.message.isError === true ? 'error' : 'success'
        : event.type === 'assistant/message' && event.data.interrupted === true ? 'interrupted' : 'unverified',
      text: text.slice(0, 4000), truncated: text.length > 4000 })
  }
  return evidence
}

/**
 * 跨会话读取周报依据，跳过派生会话和归属不唯一的会话。
 * @param ctx - 提供本机会话查询的宿主。
 * @param owner - 允许读取的租户和员工。
 * @param from - 起始时间，含该毫秒。
 * @param to - 结束时间，含该毫秒。
 * @param offset - 跳过的符合条件的依据条数。
 * @param signal - 取消扫描的信号。
 * @returns 最多 20 条依据、下一页偏移量和读取失败的会话数。末页偏移量为 null。
 */
export async function readWeeklyConversationPage(ctx: Context, owner: DailyIdentity, from: number, to: number,
  offset: number, signal: AbortSignal): Promise<{ entries: WorkEvidence[]; next_offset: number | null; unreadable: number }> {
  const records = (await ctx.sessionQuery.filterSessions([], signal)).sort((a, b) => a.header.id.localeCompare(b.header.id))
  const selected: WorkEvidence[] = []
  let position = 0
  let unreadable = 0
  for (const { header } of records) {
    signal.throwIfAborted()
    if (header.isSeeded || header.origin === 'subagent') continue
    const snapshot = await ctx.sessionQuery.readSession(header.id).catch(() => null)
    signal.throwIfAborted()
    if (snapshot === null) { unreadable++; continue }
    const [recorded, ...others] = recordedOwners(snapshot.events)
    if (others.length || recorded?.user !== owner.user || recorded.tenant !== owner.tenant) continue
    for (const entry of sessionEvidence(header.id, snapshot.events.slice(snapshot.inheritedEventCount), from, to)) {
      if (position++ < offset) continue
      if (selected.length === 20) return { entries: selected, next_offset: position - 1, unreadable }
      selected.push(entry)
    }
  }
  return { entries: selected, next_offset: null, unreadable }
}

/**
 * 合并已验证会话的工作依据，保留来源与执行结果，排除继承事件和自动生成的用户消息。
 * @param ctx - 提供本机会话快照的宿主。
 * @param sessions - 调用方已核实账号归属的会话。
 * @param signal - 取消读取的信号。
 * @param lookbackMinutes - 回看 1 至 1440 分钟，省略时从北京时间当天零点开始。
 * @param now - 查询截止的 Unix 毫秒时间。
 * @returns 查询时间范围、最近 100 条以内的依据和条数或正文是否截断。
 */
export async function readDailyEvidence(ctx: Context, sessions: readonly Session[], signal: AbortSignal,
  lookbackMinutes?: number, now = Date.now()): Promise<{
  readonly work_date: string
  readonly range_start: string
  readonly range_end: string
  readonly evidence: readonly WorkEvidence[]
  readonly truncated: boolean
}> {
  const date = beijingDay(now)
  if (lookbackMinutes !== undefined && (!Number.isSafeInteger(lookbackMinutes) || lookbackMinutes < 1 || lookbackMinutes > 1440)) {
    throw new RangeError('日报回看分钟数须为 1 到 1440 的整数')
  }
  const from = lookbackMinutes === undefined ? Date.parse(`${date}T00:00:00+08:00`) : now - lookbackMinutes * 60_000
  const evidence: WorkEvidence[] = []
  for (const session of sessions) {
    signal.throwIfAborted()
    const snapshot = await ctx.sessionQuery.readSession(session.id)
    signal.throwIfAborted()
    for (const item of sessionEvidence(session.id, snapshot.events.slice(snapshot.inheritedEventCount), from, now)) evidence.push(item)
  }
  // 全部入选会话按时间统一取最近记录，避免某个会话独占额度。
  const selected = evidence.sort((a, b) => a.time.localeCompare(b.time)).slice(-100)
  return { work_date: date, range_start: new Date(from).toISOString(), range_end: new Date(now).toISOString(),
    evidence: selected, truncated: selected.length < evidence.length || selected.some(item => item.truncated) }
}
