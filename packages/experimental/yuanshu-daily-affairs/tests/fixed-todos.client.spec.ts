/** 固定待办规则测试：每日写日报、每周五写周报、节假日提前提醒与提交状态映射。 */
import { describe, expect, it, vi } from 'vitest'
import {
  fixedTodoItemsForDate,
  weeklyReportReminderDate,
  weeklyReportRemindersForDate,
} from '../src/client/fixed-todos.ts'
import { createFixedTodoContribution, loadFixedTodoData } from '../src/client/fixed-todo-source.ts'
import type { HolidayCalendar } from '../src/client/work-calendar-holidays.ts'
import type { SourceFetch, SourceFetchInit, SourceFetchResponse } from '../src/client/source-shared.ts'

function holidays(rests: readonly string[], workdays: readonly string[] = []): HolidayCalendar {
  return { rests: new Set(rests), workdays: new Set(workdays) }
}

function json(body: unknown, status = 200): SourceFetchResponse {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

function authStorage() {
  const values: Record<string, string> = { 'workbench-client-token': 'token-1', 'yuanshu-active-tenant': '3' }
  return { values, getItem: (key: string) => values[key] ?? null }
}

describe('固定待办规则', () => {
  it('普通周在周五提醒写周报，节假日提前到节假日的前一天', () => {
    expect(weeklyReportReminderDate('2026-06-08', holidays([]))).toBe('2026-06-12')
    expect(weeklyReportReminderDate('2026-09-28', holidays(['2026-10-01', '2026-10-02']))).toBe('2026-09-30')
    expect(weeklyReportReminderDate('2026-05-04', holidays(['2026-05-08']))).toBe('2026-05-07')
    expect(weeklyReportReminderDate('2026-06-08', holidays([], ['2026-06-12']))).toBe('2026-06-12')
    expect(weeklyReportRemindersForDate('2026-09-30', holidays(['2026-10-01', '2026-10-02'])))
      .toEqual([{
        weekStart: '2026-09-28', weekEnd: '2026-10-04', dueDate: '2026-09-30', shifted: true,
      }])
    expect(weeklyReportRemindersForDate('2026-06-11', holidays([]))).toEqual([])
  })

  it('工作日生成写日报固定待办，节假日与周末不提示，调休补班日正常生成', () => {
    const restDay = holidays(['2026-10-01'])
    expect(fixedTodoItemsForDate('2026-10-01', restDay, undefined, new Map())).toEqual([])
    expect(fixedTodoItemsForDate('2026-10-03', restDay, undefined, new Map())).toEqual([])
    expect(fixedTodoItemsForDate('2026-10-10', holidays([], ['2026-10-10']), undefined, new Map())
      .map(item => item.title)).toEqual(['写日报'])
  })

  it('工作日生成写日报固定待办，周报提醒日追加写周报并反映提交状态', () => {
    const thursday = fixedTodoItemsForDate('2026-06-11', holidays([]), 'submitted', new Map())
    expect(thursday.map(item => item.title)).toEqual(['写日报'])
    expect(thursday[0]).toMatchObject({ status: '已提交', tone: 'ok', done: true, dueDate: '2026-06-11' })

    const friday = fixedTodoItemsForDate(
      '2026-06-12', holidays([]), undefined,
      new Map([['2026-06-08', 'draft']]),
    )
    expect(friday.map(item => item.title)).toEqual(['写日报', '写周报'])
    expect(friday[0]).toMatchObject({ status: '待填写', tone: 'warn', done: false })
    expect(friday[1]).toMatchObject({
      status: '草稿', tone: 'neutral', done: false, dueDate: '2026-06-12', meta: '每周五固定待办',
    })

    const shifted = fixedTodoItemsForDate('2026-09-30', holidays(['2026-10-01', '2026-10-02']), undefined, new Map())
    expect(shifted[1]).toMatchObject({ title: '写周报', meta: '节假日提前提醒' })
    expect(shifted[1]?.summary).toContain('因节假日提前提醒')
  })
})

describe('固定待办数据源', () => {
  it('请求日报月历与命中周的周报状态并返回固定待办', async () => {
    const calls: string[] = []
    const fetchImpl: SourceFetch = async (url: string, init: SourceFetchInit) => {
      calls.push(url)
      expect(init.headers.authorization).toBe('Bearer token-1')
      if (url.startsWith('/yuanshu-workbench/daily-reports/calendar')) {
        return json({ code: 200, data: { month: '2026-06', days: [{ work_date: '2026-06-12', status: 'submitted' }] } })
      }
      if (url.startsWith('/yuanshu-workbench/weekly-reports?')) {
        return json({ code: 200, data: { report: { period_start: '2026-06-08', period_end: '2026-06-14', status: 'draft', progress_summary: '' } } })
      }
      return json({}, 404)
    }
    const data = await loadFixedTodoData({
      fetch: fetchImpl, storage: authStorage(), today: () => '2026-06-12',
      holidaySource: { load: async () => holidays([]) },
    }, new AbortController().signal)
    expect(data.state).toBe('ready')
    expect(data.items.map(item => item.title)).toEqual(['写日报', '写周报'])
    expect(data.items[0]?.done).toBe(true)
    expect(data.items[1]?.status).toBe('草稿')
    expect(calls).toEqual([
      '/yuanshu-workbench/daily-reports/calendar?month=2026-06',
      '/yuanshu-workbench/weekly-reports?period_start=2026-06-08',
    ])
  })

  it('无登录凭证时返回受限状态，贡献定义默认指向工作日历', async () => {
    const data = await loadFixedTodoData({ fetch: vi.fn<SourceFetch>(), storage: { getItem: () => null } },
      new AbortController().signal)
    expect(data.state).toBe('denied')
    expect(data.items).toEqual([])
    const contribution = createFixedTodoContribution()
    expect(contribution.id).toBe('fixed-report-todos')
    expect(contribution.title).toBe('固定待办')
    expect(contribution.items?.panelId).toBe('yuanshu-my-work')
  })
})
