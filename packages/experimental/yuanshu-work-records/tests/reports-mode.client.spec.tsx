// @vitest-environment jsdom
/** 工作记录视图切换：日报、周报、工时三个视图可互相切换。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => {
  const styles = new Proxy({}, { get: (_target, key) => String(key) })
  return {
    beijingDate: () => '2026-12-21',
    reportCalendarStyles: styles,
  }
})

vi.mock('../src/client/WeeklyReportCalendar.tsx', () => ({
  WeeklyReportCalendar: ({ modeSwitcher }: { readonly modeSwitcher?: ReactNode }) => <div data-testid="weekly-view">{modeSwitcher}</div>,
}))
vi.mock('../src/client/DailyReportCalendar.tsx', () => ({
  DailyReportCalendar: ({ modeSwitcher }: { readonly modeSwitcher?: ReactNode }) => <div data-testid="daily-view">{modeSwitcher}</div>,
}))
vi.mock('../src/client/LaborReportCalendar.tsx', () => ({
  LaborReportCalendar: ({ modeSwitcher, month }: { readonly modeSwitcher?: ReactNode; readonly month: string }) =>
    <div data-testid="labor-view" data-month={month}>{modeSwitcher}</div>,
}))

import { WeeklyDailyReportsScreen } from '../src/client/WeeklyDailyReportsScreen.tsx'

const t = ((key: string) => key) as never

afterEach(cleanup)

it('在日报、周报之外提供工时第三视图并保留当前月份', () => {
  render(<WeeklyDailyReportsScreen t={t} />)
  expect(screen.getByTestId('weekly-view')).toBeTruthy()
  const group = screen.getByRole('group', { name: 'reportCalendar.mode' })
  expect(group.querySelectorAll('button')).toHaveLength(3)
  expect(screen.getByRole('button', { name: 'reportCalendar.daily' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'reportCalendar.weekly' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'reportCalendar.labor' }))
  expect(screen.getByTestId('labor-view').getAttribute('data-month')).toBe('2026-12')
  expect(screen.getByRole('button', { name: 'reportCalendar.labor' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'reportCalendar.daily' }))
  expect(screen.getByTestId('daily-view')).toBeTruthy()
})
