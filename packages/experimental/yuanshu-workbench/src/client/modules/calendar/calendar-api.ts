/** 个人日历同源数据层：校验业务回执与身份，错误交给页面保留表单；不降级为本地成功或直连数据库。 */
import type { CalendarEvent, CalendarOption } from './calendar-model.ts'
import { calendarItems, type calendarPayload } from './calendar-viewmodel.ts'
const base = '/yuanshu-workbench/personal'
/** 写入后无法核实回执时暂停重提，避免网络错误导致重复创建。 */
export class CalendarWriteUncertain extends Error {
  constructor() { super('操作结果尚未确认，请关闭弹窗后重新进入日历核对，避免重复提交') }
}
function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
const text = (value: unknown) => typeof value === 'string' ? value : ''
function identifier(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new Error('日历记录标识无效')
  return value
}
/** 成功必须同时满足 HTTP 和业务状态；提交身份切换时不采用回执。 */
async function request(path: string, signal: AbortSignal, method = 'GET', payload?: unknown): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token'), tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new Error('请先登录并选择租户')
  let response: Response
  let body: unknown
  try {
    response = await fetch(base + path, { method, signal, cache: 'no-store', redirect: 'error',
      headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant, accept: 'application/json',
        ...(payload ? { 'content-type': 'application/json' } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {}) })
    body = await response.json()
  } catch (reason) {
    if (method !== 'GET') throw new CalendarWriteUncertain()
    throw reason
  }
  signal.throwIfAborted()
  if (token !== localStorage.getItem('workbench-client-token') || tenant !== localStorage.getItem('yuanshu-active-tenant')) {
    if (method !== 'GET') throw new CalendarWriteUncertain()
    throw new Error('账号或租户已切换，请重新打开日历')
  }
  if (method !== 'GET' && (response.status >= 500 || response.ok && (!object(body) || typeof body.code !== 'number'))) {
    throw new CalendarWriteUncertain()
  }
  if (!response.ok || !object(body) || !(body.code === 0 || body.code === 200)) {
    const message = object(body) ? text(body.message) : ''
    throw new Error(message && message.length <= 300 && !/[<>]|https?:\/\/|bearer/iu.test(message)
      ? message : `日历服务操作失败（${response.status}），请检查后重试`)
  }
  return body.data
}
function list(data: unknown): readonly unknown[] {
  if (!object(data) || !Array.isArray(data.list)) throw new Error('日历列表响应不完整')
  return data.list
}
/** 按当前 CalendarEvent 契约解析全部字段；不静默丢弃异常行。 */
export function parseCalendarEvents(body: unknown): readonly CalendarEvent[] {
  if (!object(body)) throw new Error('日历响应无效')
  return list(body.data).map((row) => {
    if (!object(row) || !text(row.title) || typeof row.all_day !== 'boolean') throw new Error('日程字段不完整')
    const start = text(row.all_day ? row.start_date : row.start_at)
    if (!start) throw new Error('日程缺少开始日期或时间')
    return { id: identifier(row.id), calendarId: identifier(row.calendar_id), title: text(row.title), allDay: row.all_day,
      start, end: text(row.all_day ? row.end_date : row.end_at), description: text(row.description), location: text(row.location),
      status: text(row.status), recurrenceRule: text(row.recurrence_rule), timezone: text(row.timezone) }
  })
}
/** 查询范围只采用后台已声明的 start/end 参数。 */
export async function fetchCalendarEvents(signal: AbortSignal, range?: { readonly start: string; readonly end: string }) {
  const query = range ? '?' + new URLSearchParams(range).toString() : ''
  const rows = parseCalendarEvents({ data: await request('/calendar-events' + query, signal) })
  calendarItems(rows)
  return rows
}
/** 获取真实日历选项，默认标志只用于选择已有日历，不自动创建。 */
export async function fetchCalendars(signal: AbortSignal): Promise<readonly CalendarOption[]> {
  return list(await request('/calendars', signal)).map((row) => {
    if (!object(row) || !text(row.name)) throw new Error('日历字段不完整')
    return { id: identifier(row.id), name: text(row.name), isDefault: row.is_default === true }
  })
}
/** 兼容已有默认日历读取入口。 */
export async function fetchDefaultCalendarId(signal: AbortSignal) {
  const rows = await fetchCalendars(signal)
  return (rows.find(row => row.isDefault) ?? rows[0])?.id
}
/** 仅检测旧版未隔离缓存是否存在；不展示其内容、不删除、不跨身份自动导入。 */
export function hasLegacyCalendarItems(): boolean {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem('workbench-calendar-items') ?? '[]')
    return Array.isArray(rows) && rows.length > 0
  } catch { return true }
}
/** 创建日程，调用方等待可验证的业务成功后再关闭。 */
export function createCalendarEvent(payload: ReturnType<typeof calendarPayload>, signal: AbortSignal) {
  return request('/calendar-events', signal, 'POST', payload)
}
/** 更新完整编辑字段，保留当前日历与后台状态原值。 */
export function updateCalendarEvent(id: number, payload: ReturnType<typeof calendarPayload>, signal: AbortSignal) {
  return request(`/calendar-events/${identifier(id)}`, signal, 'PUT', payload)
}
/** 删除日程，须由用户确认后调用。 */
export function deleteCalendarEvent(id: number, signal: AbortSignal) {
  return request(`/calendar-events/${identifier(id)}`, signal, 'DELETE')
}
