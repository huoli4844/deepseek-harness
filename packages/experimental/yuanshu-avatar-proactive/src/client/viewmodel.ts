/** 待办提醒策略，采用北京时间和绝对截止时间。 */
import type { LocaleText, ReminderPreferences, TodoItem } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { defaultZhText } from './locales.ts'
import type { History } from './model.ts'

/** 支持跨午夜，起止相同表示全天免打扰。 */
export function muted(p: ReminderPreferences, now: number) {
  const time = new Date(now + 8 * 3600_000).toISOString().slice(11, 16)
  return p.quiet && (p.from < p.to ? time >= p.from && time < p.to : time >= p.from || time < p.to)
}

/** 每轮合并同一优先级，未处理的低优先级在下一轮按最新清单重新判断。
 * @param items - 当前真实待办清单。
 * @param p - 当前员工的提醒偏好。
 * @param history - 已提醒去重记录。
 * @param now - 当前毫秒时间戳。
 * @param startup - 是否为启动后的首次汇总。
 * @param t - 当前语言的翻译函数，缺省回退中文。
 * @returns 本轮提醒文案、播报文本与更新后的去重记录；无需提醒时返回 undefined。
 */
export function select(items: TodoItem[], p: ReminderPreferences, history: History, now: number, startup = false,
  t: LocaleText = defaultZhText) {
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
    const base = t(open.length === 1 ? 'reminder.startupOne' : 'reminder.startupMany', { count: open.length })
    const text = p.overdue && overdue.length ? t('reminder.withOverdue', { base, overdue: overdue.length }) : base
    return { text, speech: p.details && first ? t('reminder.withTitle', { base: text, title: first.title }) : text,
      history: { since: history.since, seen: next.concat([...keys.values()]) } }
  }
  for (const [kind, oneKey, manyKey] of [
    ['overdue', 'reminder.overdueOne', 'reminder.overdueMany'],
    ['soon', 'reminder.soonOne', 'reminder.soonMany'],
    ['added', 'reminder.addedOne', 'reminder.addedMany'],
  ] as const) {
    const group = groups[kind]
    const first = group[0]
    if (!first) continue
    const text = t(group.length === 1 ? oneKey : manyKey, { count: group.length })
    return { text, speech: p.details ? t('reminder.withTitle', { base: text, title: first.title }) : text,
      history: { since: history.since, seen: next.concat(group.flatMap(item => keys.get(item) ?? [])) } }
  }
  return undefined
}
