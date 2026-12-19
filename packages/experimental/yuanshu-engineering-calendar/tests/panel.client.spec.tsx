// @vitest-environment jsdom
/** 工程日历面板渲染测试：双视图切换、既有个人日历不退化与工作台日程只读加载，不访问真实网络。 */
import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { WorkbenchCalendarSource } from '../src/client/model.ts'

const { CHINESE, CALENDAR_ITEMS } = vi.hoisted(() => ({
  CHINESE: {
    'calendar.periodTitle': '{year} 年 {month} 月',
    'calendar.yearTitle': '{year} 年',
    'calendar.prev': '上一月',
    'calendar.next': '下一月',
    'calendar.view.month': '月视图',
    'calendar.view.year': '年视图',
    'calendar.today': '今天',
    'calendar.more': '还有 {count} 项',
    'calendar.addOn': '在 {date} 新增日程',
    'calendar.miniTitle': '{month} 月',
    'week.0': '一',
    'week.1': '二',
    'week.2': '三',
    'week.3': '四',
    'week.4': '五',
    'week.5': '六',
    'week.6': '日',
  } as Record<string, string>,
  CALENDAR_ITEMS: [{
    id: 'item-1',
    eventId: 11,
    date: '2026-12-19',
    time: '09:00',
    title: '项目评审会',
    status: 'confirmed',
    readonly: false,
    event: {
      id: 11,
      calendarId: 1,
      title: '项目评审会',
      allDay: false,
      start: '2026-12-19 09:00',
      end: '2026-12-19 10:00',
      description: '',
      location: '',
      status: 'confirmed',
      recurrenceRule: '',
    },
  }],
}))

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => ({
  ManagementTabs: ({ label, items, value, onChange }: {
    readonly label: string
    readonly items: readonly { readonly id: string; readonly label: string }[]
    readonly value: string
    readonly onChange: (value: string) => void
  }) => (
    <div role="tablist" aria-label={label}>
      {items.map(item => (
        <button key={item.id} type="button" role="tab" aria-selected={value === item.id}
          onClick={() => { onChange(item.id) }}>
          {item.label}
        </button>
      ))}
    </div>
  ),
  workbenchChinese: CHINESE,
  calendarToday: () => new Date(2026, 11, 19),
  isoOf: (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
  lunarLabel: () => '',
  calendarItemSummary: (item: { readonly title: string }) => item.title,
  CalendarItemForm: () => null,
  engineeringCalendarStyles: new Proxy<Record<string, string>>({}, {
    get: (_target, key) => typeof key === 'string' ? key : '',
  }),
  useCalendarItems: () => ({
    allItems: CALENDAR_ITEMS,
    legacyPresent: false,
    calendars: [],
    loading: false,
    busy: false,
    uncertain: false,
    error: '',
    notice: '',
    form: undefined,
    draft: {
      title: '', calendarId: '', allDay: true, date: '', time: '', endDate: '', endTime: '', location: '', description: '',
    },
    setDraft: () => undefined,
    openAdd: () => undefined,
    openEdit: () => undefined,
    closeForm: () => undefined,
    saveItem: () => undefined,
    removeItem: () => undefined,
  }),
}))

vi.mock('@deepseek-ai/dsh-client-ui-primitives/client', () => ({
  Button: ({ children, onClick }: { readonly children?: ReactNode; readonly variant?: string; readonly onClick?: () => void }) => (
    <button type="button" onClick={onClick}>{children}</button>
  ),
}))

import { Panel } from '../src/client/Panel.tsx'
import { WorkbenchCalendar } from '../src/client/WorkbenchCalendar.tsx'

const SNAPSHOT = {
  calendar: {
    state: 'ready' as const,
    data: [{ title: 'M1 样机验证', detail: '计划日期 · 2026-12-25 · 责任人 张工' }],
  },
  assistant: {
    state: 'ready' as const,
    data: [{ kind: 'risk' as const, id: 1, title: '采购交付延期', deadline: '2026-12-22', status: 'open' }],
  },
}

function readySource(load = vi.fn(async () => ({ state: 'ready' as const, snapshot: SNAPSHOT }))): WorkbenchCalendarSource & { readonly load: typeof load } {
  return { load }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('默认展示个人日历月视图，保留月/年切换与日程渲染，并可切到工作台日程再切回', async () => {
  const source = readySource()
  render(<Panel source={source} />)

  expect(screen.getByRole('tab', { name: '个人日历' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('heading', { name: '2026 年 12 月' })).toBeTruthy()
  expect(screen.getAllByText('项目评审会').length).toBeGreaterThan(0)
  expect(source.load).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: '年视图' }))
  expect(screen.getByRole('heading', { name: '2026 年' })).toBeTruthy()
  expect(screen.getAllByRole('button', { name: /^\d+ 月$/u })).toHaveLength(12)
  fireEvent.click(screen.getByRole('button', { name: '月视图' }))
  expect(screen.getByRole('heading', { name: '2026 年 12 月' })).toBeTruthy()

  fireEvent.click(screen.getByRole('tab', { name: '工作台日程' }))
  expect(await screen.findByText('M1 样机验证', { selector: 'button' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '2026 年 12 月' })).toBeTruthy()
  expect(screen.getAllByText('采购交付延期').length).toBeGreaterThan(0)
  expect(screen.getByText('共 2 条')).toBeTruthy()
  expect(screen.getAllByText('来源：岗位工作台投影 A').length).toBeGreaterThan(0)
  expect(screen.getByRole('tab', { name: '工作台日程' }).getAttribute('aria-selected')).toBe('true')
  expect(source.load).toHaveBeenCalledTimes(1)

  fireEvent.click(screen.getByRole('button', { name: 'M1 样机验证' }))
  const detail = within(screen.getByRole('complementary', { name: '事项详情' }))
  expect(detail.getByText('计划日期 · 2026-12-25 · 责任人 张工')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '列表视图' }))
  expect(screen.getByText('详情：计划日期 · 2026-12-25 · 责任人 张工')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '刷新' }))
  await vi.waitFor(() => { expect(source.load).toHaveBeenCalledTimes(2) })

  fireEvent.click(screen.getByRole('tab', { name: '个人日历' }))
  expect(screen.getByRole('heading', { name: '2026 年 12 月' })).toBeTruthy()
  expect(screen.getAllByText('项目评审会').length).toBeGreaterThan(0)
})

it('工作台日程如实展示未登录、失败与身份切换迟到响应，不覆盖当前页面', async () => {
  const login = render(<Panel source={{ load: async () => ({ state: 'login-required' }) }} />)
  fireEvent.click(screen.getByRole('tab', { name: '工作台日程' }))
  expect(await screen.findByText('未登录或登录已失效，请先登录后再查看工作台日程。')).toBeTruthy()
  login.unmount()

  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const failed = vi.fn(async () => { throw new Error('offline') })
  const failure = render(<Panel source={{ load: failed }} />)
  fireEvent.click(screen.getByRole('tab', { name: '工作台日程' }))
  expect(await screen.findByText('工作台日程读取失败，请稍后刷新重试。')).toBeTruthy()
  expect(errors).toHaveBeenCalled()
  failure.unmount()

  render(<WorkbenchCalendar source={{ load: async () => ({ state: 'stale' }) }} />)
  expect(screen.getByText('正在读取工作台日程……')).toBeTruthy()
  expect(screen.queryByText('M1 样机验证')).toBeNull()
})
