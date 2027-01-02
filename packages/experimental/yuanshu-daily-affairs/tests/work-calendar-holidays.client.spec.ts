/** 工作日历节假日数据层测试：解析本地接口、合并休假日与调休补班日。 */
import { describe, expect, it } from 'vitest'
import {
  createLiveHolidaySource,
  holidayKindOf,
  isWorkday,
  parseHolidayYear,
} from '../src/client/work-calendar-holidays.ts'
import type { SourceFetch, SourceFetchResponse } from '../src/client/source-shared.ts'

function json(body: unknown, status = 200): SourceFetchResponse {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

function authStorage() {
  const values: Record<string, string> = { 'workbench-client-token': 'token-1', 'yuanshu-active-tenant': '3' }
  return { getItem: (key: string) => values[key] ?? null }
}

describe('节假日数据层', () => {
  it('解析年度作息并区分休假日、调休补班日与普通周末', async () => {
    expect(parseHolidayYear({ data: { year: 2026, rests: ['2026-10-01'], workdays: ['2026-10-10'] } }))
      .toEqual({ year: 2026, rests: ['2026-10-01'], workdays: ['2026-10-10'] })
    expect(parseHolidayYear({ data: { year: 2026, rests: ['bad'], workdays: [] } })).toBeUndefined()

    const calls: string[] = []
    const fetchImpl: SourceFetch = async (url) => {
      calls.push(url)
      return json({ data: { year: 2026, rests: ['2026-10-01', '2026-10-02'], workdays: ['2026-10-10'] } })
    }
    const calendar = await createLiveHolidaySource({ fetch: fetchImpl, storage: authStorage() })
      .load([2026], new AbortController().signal)
    expect(calls).toEqual(['/yuanshu-workbench/holidays?year=2026'])
    expect(calendar.rests.has('2026-10-01')).toBe(true)
    expect(calendar.workdays.has('2026-10-10')).toBe(true)
    expect(holidayKindOf(calendar, '2026-10-01')).toBe('rest')
    expect(holidayKindOf(calendar, '2026-10-10')).toBe('workday')
    expect(holidayKindOf(calendar, '2026-10-03')).toBeUndefined()
    expect(isWorkday(calendar, '2026-10-01')).toBe(false)
    expect(isWorkday(calendar, '2026-10-10')).toBe(true)
    expect(isWorkday(calendar, '2026-10-03')).toBe(false)
    expect(isWorkday(calendar, '2026-06-12')).toBe(true)
  })
})
