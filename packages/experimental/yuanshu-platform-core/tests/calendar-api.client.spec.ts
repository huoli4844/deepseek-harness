// @vitest-environment jsdom
/** 个人日历契约回归：后台字段、北京时间、业务失败与身份切换，不连接云端。 */
import { afterEach, expect, it, vi } from 'vitest'
import { CalendarWriteUncertain, createCalendarEvent, fetchCalendarEvents,
  fetchCalendars, parseCalendarEvents } from '../src/client/modules/calendar/calendar-api.ts'
import { calendarItems, calendarPayload, emptyCalendarDraft, eventDraft } from '../src/client/modules/calendar/calendar-viewmodel.ts'
const event = { id: 7, calendar_id: 3, title: '项目评审', all_day: false, start_at: '2026-12-07T01:30:00Z',
  end_at: '2026-12-07T02:30:00Z', description: '检查交付', location: '会议室', status: 'server-value',
  recurrence_rule: '', timezone: 'Asia/Shanghai' }
afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })
function login() { localStorage.setItem('workbench-client-token', 'test'); localStorage.setItem('yuanshu-active-tenant', 'tenant-a') }
it('保留结束时间地点说明及后台原状态，明确时间戳统一转北京时间', () => {
  const rows = parseCalendarEvents({ data: { list: [event] } })
  expect(eventDraft(rows[0]!)).toMatchObject({ date: '2026-12-07', time: '09:30', endTime: '10:30', status: 'server-value' })
  expect(calendarItems(rows)[0]).toMatchObject({ eventId: 7, time: '09:30' })
  expect(calendarPayload(eventDraft(rows[0]!))).toMatchObject({ calendar_id: 3, start_at: '2026-12-07T09:30:00+08:00',
    end_at: '2026-12-07T10:30:00+08:00', status: 'server-value', location: '会议室' })
})
it('全天日期保持业务日期，无时区定时时刻拒绝猜测，不丢失异常记录', () => {
  const rows = parseCalendarEvents({ data: { list: [{ ...event, all_day: true, start_date: '2026-12-07T00:00:00Z', end_date: '2026-12-08T00:00:00Z' }] } })
  expect(eventDraft(rows[0]!)).toMatchObject({ date: '2026-12-07', endDate: '2026-12-08', allDay: true, time: '' })
  expect(() => calendarItems(parseCalendarEvents({ data: { list: [{ ...event, start_at: '2026-12-07T09:00:00' }] } }))).toThrow('时区')
  expect(() => parseCalendarEvents({ data: { list: [{ ...event, title: '' }] } })).toThrow()
})
it('新增不造状态；日期时间互斥清理且拒绝倒置区间', () => {
  const draft = { ...emptyCalendarDraft('2026-12-07'), calendarId: '3', title: '事项' }
  const payload = calendarPayload(draft)
  expect(payload).not.toHaveProperty('status')
  expect(payload).toMatchObject({ all_day: true, start_date: '2026-12-07T00:00:00+08:00', start_at: null, end_at: null })
  expect(() => calendarPayload({ ...draft, endDate: '2026-12-06' })).toThrow('早于')
  expect(() => calendarPayload({ ...draft, allDay: false, time: '' })).toThrow('开始时间')
  expect(() => calendarPayload({ ...draft, date: '2026-02-30' })).toThrow('日期')
})
it('使用正式list响应和start/end查询，不把业务失败当作HTTP成功', async () => {
  login()
  const request = vi.fn().mockResolvedValueOnce(Response.json({ code: 200, data: { list: [event] } }))
    .mockResolvedValueOnce(Response.json({ code: 200, data: { list: [{ id: 3, name: '工作', is_default: true }] } }))
    .mockResolvedValueOnce(Response.json({ code: 400, message: '日期格式错误' }))
  vi.stubGlobal('fetch', request)
  expect(await fetchCalendarEvents(new AbortController().signal, { start: '2026-12-01', end: '2026-12-31' })).toHaveLength(1)
  expect(String(request.mock.calls[0]?.[0])).toContain('start=2026-12-01&end=2026-12-31')
  expect(await fetchCalendars(new AbortController().signal)).toEqual([{ id: 3, name: '工作', isDefault: true }])
  await expect(createCalendarEvent(calendarPayload({ ...emptyCalendarDraft('2026-12-07'), title: '事项', calendarId: '3' }),
    new AbortController().signal)).rejects.toThrow('日期格式错误')
})
it('身份变化和缺少业务回执不能发布成功', async () => {
  login()
  vi.stubGlobal('fetch', vi.fn(async () => {
    localStorage.setItem('yuanshu-active-tenant', 'tenant-b')
    return Response.json({ code: 200, data: { list: [] } })
  }))
  await expect(fetchCalendarEvents(new AbortController().signal)).rejects.toThrow('租户')
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: { list: [] } })))
  await expect(fetchCalendarEvents(new AbortController().signal)).rejects.toThrow('操作失败')
})
it('写请求网络中断或服务端故障按结果不确定处理，不能直接重复创建', async () => {
  login()
  const draft = calendarPayload({ ...emptyCalendarDraft('2026-12-07'), title: '事项', calendarId: '3' })
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('连接中断'))
    .mockResolvedValueOnce(Response.json({ code: 500 }, { status: 503 })))
  for (let i = 0; i < 2; i++) {
    await expect(createCalendarEvent(draft, new AbortController().signal)).rejects.toBeInstanceOf(CalendarWriteUncertain)
  }
})
