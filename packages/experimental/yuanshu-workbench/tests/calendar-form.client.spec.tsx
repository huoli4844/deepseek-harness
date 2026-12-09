// @vitest-environment jsdom
/** 日程表单渲染冒烟：正式字段、全天/时间切换、中文及等待状态，不连接后台。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { CalendarItemForm } from '../src/client/modules/calendar/CalendarItemForm.tsx'
import { emptyCalendarDraft } from '../src/client/modules/calendar/calendar-viewmodel.ts'
import { zh } from '../src/client/core/locales/locales.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
vi.mock('../src/client/shared/BusinessFormModal.tsx', () => ({
  WorkbenchModal: ({ title, children, footer }: { readonly title: string; readonly children: ReactNode; readonly footer: ReactNode }) =>
    <div role="dialog" aria-label={title}>{children}{footer}</div>,
}))
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = key => strings[key] ?? key
afterEach(cleanup)
it('展示真实日历及全天字段，不展示演示任务和自造的状态选项', () => {
  const setDraft = vi.fn()
  render(<CalendarItemForm t={t} form={{ kind: 'add', date: '2026-12-07' }}
    draft={emptyCalendarDraft('2026-12-07')} calendars={[{ id: 3, name: '工作日历', isDefault: true }]}
    busy={false} error="" setDraft={setDraft} onSave={() => {}} onRemove={() => {}} onClose={() => {}} />)
  expect(screen.getByRole('combobox', { name: '所属日历' })).toBeTruthy()
  expect(screen.getByRole('option', { name: '工作日历' })).toHaveProperty('value', '3')
  expect(screen.queryByLabelText('开始时间')).toBeNull()
  fireEvent.click(screen.getByRole('checkbox', { name: '全天日程' }))
  expect(setDraft).toHaveBeenCalledWith(expect.objectContaining({ allDay: false }))
  expect(screen.queryByText('关联项目任务')).toBeNull()
  expect(screen.queryByRole('option', { name: '转为风险' })).toBeNull()
})
it('处理中禁用保存和取消，失败消息在原表单显示', () => {
  render(<CalendarItemForm t={t} form={{ kind: 'edit', id: 7 }}
    draft={{ ...emptyCalendarDraft('2026-12-07'), allDay: false, time: '09:00', title: '评审' }}
    calendars={[{ id: 3, name: '工作', isDefault: true }]} busy error="日期校验失败"
    setDraft={() => {}} onSave={() => {}} onRemove={() => {}} onClose={() => {}} />)
  expect(screen.getByLabelText('开始时间')).toHaveProperty('value', '09:00')
  expect(screen.getByRole('button', { name: '正在处理…' })).toHaveProperty('disabled', true)
  expect(screen.getByRole('button', { name: '取消' })).toHaveProperty('disabled', true)
  expect(screen.getByRole('alert').textContent).toBe('日期校验失败')
})
