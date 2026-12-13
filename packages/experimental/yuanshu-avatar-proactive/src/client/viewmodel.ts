/** 待办提醒策略，采用北京时间和绝对截止时间。 */
import type { ReminderPreferences, TodoItem } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { History } from './model.ts'

/** 支持跨午夜，起止相同表示全天免打扰。 */
export function muted(p: ReminderPreferences, now: number) {
  const time = new Date(now + 8 * 3600_000).toISOString().slice(11, 16)
  return p.quiet && (p.from < p.to ? time >= p.from && time < p.to : time >= p.from || time < p.to)
}

/** 每轮合并同一优先级，未处理的低优先级在下一轮按最新清单重新判断。 */
export function select(items: TodoItem[], p: ReminderPreferences, history: History, now: number, startup = false) {
  const seen = new Set(history.seen)
  const open = items.filter(item => !item.done)
  const keep = new Set(open.map(item => item.id))
  const next = history.seen.filter(key => keep.has(key.split(':')[0] ?? ''))
  const groups = { overdue: [] as TodoItem[], soon: [] as TodoItem[], added: [] as TodoItem[] }
  const keys = new Map<TodoItem, string>()
  for (const item of open) {
    const due = Date.parse(item.dueAt ?? '')
    const kind = due <= now ? 'overdue' : due <= now + 86400_000 ? 'soon' : 'added'
    if (!p[kind] || (kind === 'added' && Date.parse(item.createdAt) <= history.since)) continue
    const key = `${item.id}:${kind}:${kind === 'added' ? '' : due}`
    if (seen.has(key)) continue
    keys.set(item, key)
    groups[kind].push(item)
  }
  if (startup && open.length) {
    const overdue = open.filter(item => Date.parse(item.dueAt ?? '') <= now)
    const first = overdue[0] ?? groups.soon[0] ?? open[0]
    const text = `你有 ${open.length} 项待办未完成${p.overdue && overdue.length ? `，其中 ${overdue.length} 项已逾期` : ''}`
    return { text, speech: p.details && first ? `${text}。${first.title}` : text,
      history: { since: history.since, seen: next.concat([...keys.values()]) } }
  }
  for (const [kind, label] of [['overdue', '已逾期'], ['soon', '将在 24 小时内到期'], ['added', '为新增事项']] as const) {
    const group = groups[kind]
    const first = group[0]
    if (!first) continue
    const text = kind === 'added' ? `新增 ${group.length} 项待办` : `有 ${group.length} 项待办${label}`
    return { text, speech: p.details ? `${text}。${first.title}` : text,
      history: { since: history.since, seen: next.concat(group.flatMap(item => keys.get(item) ?? [])) } }
  }
  return undefined
}
