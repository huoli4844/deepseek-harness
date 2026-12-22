/** 节假日年度缓存验证 SQLite 命中、首次远端填充和重启读取。 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { HolidayCalendarStore } from '../src/holiday-calendar.ts'

const logger = { warn: vi.fn() }
const directories: string[] = []
afterEach(() => { for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true }) })
const payload = { code: 0, holiday: {
  spring: { date: '2026-02-17', holiday: true },
  makeup: { date: '2026-02-14', holiday: false },
} }

it('缺少年度记录时获取并持久化，后续读取直接使用数据库', async () => {
  const store = new HolidayCalendarStore(':memory:')
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(payload)))
  try {
    await expect(store.load(2026, logger)).resolves.toEqual({
      year: 2026, rests: ['2026-02-17'], workdays: ['2026-02-14'], source: 'live',
    })
    await expect(store.load(2026, logger)).resolves.toMatchObject({ source: 'database' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  } finally {
    fetchMock.mockRestore()
    store.close()
  }
})

it('公网请求失败且数据库无记录时报告失败', async () => {
  const store = new HolidayCalendarStore(':memory:')
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'))
  try {
    await expect(store.load(2026, logger)).rejects.toThrow('offline')
    expect(logger.warn).toHaveBeenCalledOnce()
  } finally {
    fetchMock.mockRestore()
    store.close()
  }
})

it('关闭后重开数据库仍返回已保存的年度数据', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'yuanshu-holidays-'))
  directories.push(directory)
  const path = join(directory, 'holidays.sqlite')
  const first = new HolidayCalendarStore(path)
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(payload)))
  try {
    await first.load(2026, logger)
  } finally {
    first.close()
    fetchMock.mockRestore()
  }
  const reopened = new HolidayCalendarStore(path)
  const unexpectedFetch = vi.spyOn(globalThis, 'fetch')
  try {
    await expect(reopened.load(2026, logger)).resolves.toEqual({
      year: 2026, rests: ['2026-02-17'], workdays: ['2026-02-14'], source: 'database',
    })
    expect(unexpectedFetch).not.toHaveBeenCalled()
  } finally {
    unexpectedFetch.mockRestore()
    reopened.close()
  }
})
