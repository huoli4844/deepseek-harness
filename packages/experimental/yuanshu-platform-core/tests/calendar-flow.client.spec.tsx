// @vitest-environment jsdom
/** 日历交互回归：保存期间不关闭、失败可编辑重试、后台记录可更新及确认删除。 */
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useCalendarItems } from '../src/client/modules/calendar/calendar-shared.ts'
import * as api from '../src/client/modules/calendar/calendar-api.ts'
vi.mock('../src/client/modules/calendar/calendar-api.ts', () => ({
  fetchCalendarEvents: vi.fn(), fetchCalendars: vi.fn(), createCalendarEvent: vi.fn(),
  updateCalendarEvent: vi.fn(), deleteCalendarEvent: vi.fn(), hasLegacyCalendarItems: vi.fn(() => false),
  CalendarWriteUncertain: class extends Error {},
}))
const event = { id: 7, calendarId: 3, title: '已有日程', allDay: true, start: '2026-12-07', end: '',
  description: '', location: '', status: 'original', recurrenceRule: '', timezone: 'Asia/Shanghai' }
afterEach(() => { vi.resetAllMocks() })
function prepare() {
  vi.mocked(api.fetchCalendarEvents).mockResolvedValue([event])
  vi.mocked(api.fetchCalendars).mockResolvedValue([{ id: 3, name: '工作', isDefault: true }])
}
it('保存等待期间不关闭且不重复提交，失败保留输入，重试成功才关闭', async () => {
  prepare()
  let reject!: (reason: Error) => void
  vi.mocked(api.createCalendarEvent).mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail }))
    .mockResolvedValueOnce({})
  const { result } = renderHook(() => useCalendarItems())
  await waitFor(() => { expect(result.current.loading).toBe(false) })
  act(() => { result.current.openAdd('2026-12-07') })
  act(() => { result.current.setDraft({ ...result.current.draft, title: '新事项' }) })
  act(() => { result.current.saveItem(); result.current.saveItem(); result.current.closeForm() })
  expect(result.current.form?.kind).toBe('add')
  expect(result.current.busy).toBe(true)
  expect(api.createCalendarEvent).toHaveBeenCalledTimes(1)
  await act(async () => { reject(new Error('字段校验失败')) })
  expect(result.current.error).toBe('字段校验失败')
  expect(result.current.draft.title).toBe('新事项')
  expect(result.current.form?.kind).toBe('add')
  await act(async () => { result.current.saveItem() })
  expect(result.current.form).toBeUndefined()
  expect(result.current.notice).toBe('日程已保存')
})
it('真实后台日程可编辑，删除先转为确认再调用接口，失败保留确认弹窗', async () => {
  prepare()
  vi.mocked(api.updateCalendarEvent).mockResolvedValue({})
  vi.mocked(api.deleteCalendarEvent).mockRejectedValueOnce(new Error('无删除权限')).mockResolvedValueOnce({})
  const { result } = renderHook(() => useCalendarItems())
  await waitFor(() => { expect(result.current.loading).toBe(false) })
  act(() => { result.current.openEdit(result.current.allItems[0]!) })
  expect(result.current.draft.status).toBe('original')
  await act(async () => { result.current.saveItem() })
  expect(api.updateCalendarEvent).toHaveBeenCalledWith(7, expect.objectContaining({ status: 'original', calendar_id: 3 }), expect.any(AbortSignal))
  act(() => { result.current.openEdit(result.current.allItems[0]!) })
  act(() => { result.current.removeItem() })
  expect(result.current.form?.kind).toBe('delete')
  expect(api.deleteCalendarEvent).not.toHaveBeenCalled()
  await act(async () => { result.current.saveItem() })
  expect(result.current.form?.kind).toBe('delete')
  expect(result.current.error).toBe('无删除权限')
  await act(async () => { result.current.saveItem() })
  expect(result.current.form).toBeUndefined()
})
it('保存成功但列表更新失败不重新提交，显示明确的成功与读取失败状态', async () => {
  prepare()
  vi.mocked(api.createCalendarEvent).mockResolvedValue({})
  const { result } = renderHook(() => useCalendarItems())
  await waitFor(() => { expect(result.current.loading).toBe(false) })
  vi.mocked(api.fetchCalendarEvents).mockRejectedValue(new Error('网络错误'))
  act(() => { result.current.openAdd('2026-12-07') })
  act(() => { result.current.setDraft({ ...result.current.draft, title: '事项' }) })
  await act(async () => { result.current.saveItem() })
  expect(result.current.form).toBeUndefined()
  expect(result.current.notice).toBe('日程已保存')
  expect(result.current.error).toContain('操作已成功')
  expect(api.createCalendarEvent).toHaveBeenCalledTimes(1)
})
it('回执不确定时保留草稿并暂停重提，避免网络中断后重复创建', async () => {
  prepare()
  vi.mocked(api.createCalendarEvent).mockRejectedValue(new api.CalendarWriteUncertain())
  const { result } = renderHook(() => useCalendarItems())
  await waitFor(() => { expect(result.current.loading).toBe(false) })
  act(() => { result.current.openAdd('2026-12-07') })
  act(() => { result.current.setDraft({ ...result.current.draft, title: '事项' }) })
  await act(async () => { result.current.saveItem() })
  expect(result.current.uncertain).toBe(true)
  expect(result.current.form?.kind).toBe('add')
  await act(async () => { result.current.saveItem() })
  expect(api.createCalendarEvent).toHaveBeenCalledTimes(1)
})
