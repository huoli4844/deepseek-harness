/** 日程字段投影和输入校验：按北京时间解释明确时间戳，不依赖 React、网络或设备时区。 */
import type { CalendarDraft, CalendarEvent, CalendarItem } from './calendar-model.ts'

/** 北京业务日期，调用方的日历运算使用无时区日期载体。 */
export function isoOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
/** 返回北京今天的日期载体，避免日历网格随设备时区偏移。 */
export function calendarToday(): Date {
  const value = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
  return new Date(`${value}T12:00:00`)
}
/** 明确时区的时刻转北京时间；无时区时间不自行解释。 */
export function beijingParts(value: string): { readonly date: string; readonly time: string } {
  if (!value) return { date: '', time: '' }
  if (/^\d{4}-\d{2}-\d{2}$/u.test(value)) return { date: value, time: '' }
  if (!/(Z|[+-]\d{2}:?\d{2})$/iu.test(value) || !Number.isFinite(Date.parse(value))) throw new Error('日程时间缺少有效时区，请核对后台时间定义')
  const parts = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit',
    day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value))
  const get = (key: string) => parts.find(item => item.type === key)?.value ?? ''
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` }
}
/** 全天记录使用日期分量；不按设备时区移动业务日期。 */
export function eventDraft(event: CalendarEvent): CalendarDraft {
  const start = event.allDay ? { date: event.start.slice(0, 10), time: '' } : beijingParts(event.start)
  const end = event.allDay ? { date: event.end.slice(0, 10), time: '' } : beijingParts(event.end)
  return { calendarId: String(event.calendarId), title: event.title, date: start.date, time: start.time,
    endDate: end.date, endTime: end.time, allDay: event.allDay, description: event.description, location: event.location,
    status: event.status, recurrenceRule: event.recurrenceRule, timezone: event.timezone }
}
/** 将事件投影到起始日，结束日期含义和重复展开规则未定义时不生成虚构实例。 */
export function calendarItems(events: readonly CalendarEvent[]): readonly CalendarItem[] {
  return events.map((event) => {
    const draft = eventDraft(event)
    return { id: `real-${event.id}`, eventId: event.id, date: draft.date, ...(draft.time ? { time: draft.time } : {}),
      title: event.title, status: event.status, event }
  })
}
/** 完整日程提示保留全天、起止、地点及后台状态，不将状态代码擅自翻译。 */
export function calendarItemSummary(item: CalendarItem): string {
  const draft = eventDraft(item.event)
  return [item.title, draft.allDay ? '全天' : `${draft.date} ${draft.time}（北京时间）`,
    draft.endDate ? `结束：${draft.endDate} ${draft.endTime}` : '', draft.location, draft.description,
    draft.status ? `后台状态：${draft.status}` : ''].filter(Boolean).join('\n')
}
/** 新日程不预填未经定义的状态或重复规则。 */
export function emptyCalendarDraft(date = ''): CalendarDraft {
  return { calendarId: '', title: '', date, time: '', endDate: '', endTime: '', allDay: true,
    description: '', location: '', status: '', recurrenceRule: '', timezone: 'Asia/Shanghai' }
}
/** 当前请求字段：日期/时间二选一，定时日程显式携带北京时间偏移。 */
export function calendarPayload(draft: CalendarDraft) {
  const id = Number(draft.calendarId)
  if (!Number.isSafeInteger(id) || id < 1) throw new Error('请选择所属日历')
  if (!draft.title.trim()) throw new Error('请填写日程标题')
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/u.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
  if (!validDate(draft.date) || draft.endDate && !validDate(draft.endDate)) throw new Error('请填写有效日期')
  if (!draft.allDay && (!/^\d{2}:\d{2}$/u.test(draft.time) || !Number.isFinite(Date.parse(`${draft.date}T${draft.time}:00+08:00`)))) {
    throw new Error('请填写有效的开始时间')
  }
  if (!draft.allDay && (!!draft.endDate !== !!draft.endTime)) throw new Error('结束日期和时间请同时填写')
  const start = draft.allDay ? draft.date : `${draft.date}T${draft.time}:00+08:00`
  const end = draft.endDate ? draft.allDay ? draft.endDate : `${draft.endDate}T${draft.endTime}:00+08:00` : ''
  if (end && (!Number.isFinite(Date.parse(end)) || Date.parse(end) < Date.parse(start))) throw new Error('结束时间不能早于开始时间')
  return { calendar_id: id, title: draft.title.trim(), all_day: draft.allDay, description: draft.description,
    location: draft.location, timezone: draft.timezone, ...(draft.status ? { status: draft.status } : {}),
    recurrence_rule: draft.recurrenceRule,
    start_at: draft.allDay ? null : start, end_at: draft.allDay ? null : end || null,
    start_date: draft.allDay ? `${start}T00:00:00+08:00` : null,
    end_date: draft.allDay && end ? `${end}T00:00:00+08:00` : null }
}
