// @vitest-environment jsdom
/** 工时视图回归：按月查询本人记录、项目筛选及新增、编辑、删除操作。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { LaborRecord, RegistrationProject } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

const mocks = vi.hoisted(() => ({
  listLaborMonth: vi.fn(),
  saveLabor: vi.fn(),
  deleteLabor: vi.fn(),
}))

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', () => {
  const styles = new Proxy({}, { get: (_target, key) => String(key) })
  return {
    beijingDate: () => '2026-12-21',
    moveMonth: (month: string, offset: number) => {
      const [year, monthNumber] = month.split('-').map(Number)
      const date = new Date(Date.UTC(year ?? 0, (monthNumber ?? 1) - 1 + offset, 1))
      return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
    },
    laborTypes: ['direct', 'indirect', 'meeting', 'overtime', 'training'],
    validLaborHours: (value: string) => /^\d{1,3}(?:\.\d{1,2})?$/u.test(value) && Number(value) > 0,
    registrationWriteError: (error: unknown) => (error as { status?: number } | undefined)?.status === 409
      ? 'registration.conflict' : 'registration.writeError',
    readCurrentEmployeeId: async () => 12,
    listLaborMonth: mocks.listLaborMonth,
    saveLabor: mocks.saveLabor,
    deleteLabor: mocks.deleteLabor,
    registrationStyles: styles,
  }
})

import { LaborReportCalendar } from '../src/client/LaborReportCalendar.tsx'

const t = ((key: string, params?: Record<string, string>) => params === undefined
  ? key : `${key}(${Object.values(params).join(',')})`) as never

const projects: readonly RegistrationProject[] = [
  { id: 1, code: 'P1', name: '项目一' },
  { id: 2, code: 'P2', name: '项目二' },
]

function record(id: number, overrides: Partial<LaborRecord> = {}): LaborRecord {
  return {
    id, user_id: 12, project_id: 1, work_date: '2026-12-20', hours: '8',
    work_type: 'direct', description: '完成设计', status: 'draft', can_edit: true, can_submit: false,
    ...overrides,
  }
}

interface SavedDraft {
  readonly work_date: string
  readonly hours: string
  readonly work_type: string
  readonly description: string
}

let records: LaborRecord[]
let nextId = 21

beforeEach(() => {
  nextId = 21
  records = [
    record(11),
    record(12, { project_id: 2, work_date: '2026-12-18', hours: '4', work_type: 'meeting',
      description: '评审会议', status: 'approved', can_edit: false }),
    record(13, { user_id: 99, description: '他人记录' }),
  ]
  mocks.listLaborMonth.mockImplementation(async () => ({ projects, records: [...records] }))
  mocks.saveLabor.mockImplementation(async (projectCode: string, recordId: number | undefined, draft: SavedDraft) => {
    const projectId = projects.find(project => project.code === projectCode)?.id ?? 1
    if (recordId === undefined) {
      const created = record(nextId++, { project_id: projectId, ...draft, status: 'draft' })
      records = [...records, created]
      return created
    }
    const current = records.find(item => item.id === recordId)
    if (current === undefined) throw new Error('missing record')
    const updated = { ...current, project_id: projectId, ...draft }
    records = records.map(item => item.id === recordId ? updated : item)
    return updated
  })
  mocks.deleteLabor.mockImplementation(async (_projectCode: string, recordId: number) => {
    records = records.filter(item => item.id !== recordId)
    return recordId
  })
})

afterEach(() => { cleanup(); vi.clearAllMocks() })

function renderView(onMonth = vi.fn()) {
  render(<LaborReportCalendar t={t} month="2026-12" date="2026-12-21" onMonth={onMonth} />)
  return { onMonth }
}

function inputValue(label: string, index = 0): string {
  return (screen.getAllByLabelText(label)[index] as HTMLInputElement).value
}

function inputDisabled(label: string, index = 0): boolean {
  return (screen.getAllByLabelText(label)[index] as HTMLInputElement).disabled
}

it('按月份加载本人历史工时并支持项目筛选和月份切换', async () => {
  const { onMonth } = renderView()
  expect(await screen.findByText('完成设计')).toBeTruthy()
  expect(screen.getByText('评审会议')).toBeTruthy()
  expect(screen.queryByText('他人记录')).toBeNull()
  expect(document.body.textContent).toContain('labor.hourValue(12.00)')
  expect(document.body.textContent).toContain('laborReport.dayTotal(8.00,1)')
  expect(document.body.textContent).toContain('registration.draft')
  expect(document.body.textContent).toContain('registration.approved')
  expect(mocks.listLaborMonth).toHaveBeenCalledWith(
    expect.objectContaining({ dateFrom: '2026-12-01', dateTo: '2026-12-31', userId: 12 }), expect.any(AbortSignal))

  fireEvent.click(screen.getByRole('button', { name: 'laborReport.addSameDay 2026-12-20' }))
  expect(inputValue('labor.work_date')).toBe('2026-12-20')

  fireEvent.change(screen.getByLabelText('laborReport.projectFilter'), { target: { value: 'P2' } })
  expect(screen.queryByText('完成设计')).toBeNull()
  expect(screen.getByText('评审会议')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'labor.previousMonth' }))
  expect(onMonth).toHaveBeenCalledWith('2026-11')
  fireEvent.change(screen.getByLabelText('laborReport.monthPicker'), { target: { value: '2026-10' } })
  expect(onMonth).toHaveBeenCalledWith('2026-10')
})

it('新增工时校验必填项并在保存后刷新记录列表', async () => {
  renderView()
  await screen.findByText('完成设计')
  fireEvent.click(screen.getByRole('button', { name: 'labor.add' }))
  fireEvent.click(screen.getByRole('button', { name: 'registration.save' }))
  expect(screen.getByRole('alert').textContent).toBe('labor.hoursError')
  expect(mocks.saveLabor).not.toHaveBeenCalled()

  fireEvent.change(screen.getAllByLabelText('labor.project')[0]!, { target: { value: 'P2' } })
  fireEvent.change(screen.getAllByLabelText('labor.hours')[0]!, { target: { value: '6.5' } })
  fireEvent.change(screen.getAllByLabelText('labor.description')[0]!, { target: { value: '新增工时' } })
  fireEvent.click(screen.getByRole('button', { name: 'registration.save' }))
  await waitFor(() => {
    expect(mocks.saveLabor).toHaveBeenCalledWith('P2', undefined, {
      work_date: '2026-12-21', hours: '6.5', work_type: 'direct', description: '新增工时',
    }, expect.any(AbortSignal))
  })
  expect((await screen.findByRole('status')).textContent).toBe('laborReport.saved')
  expect(await screen.findByText('新增工时')).toBeTruthy()
})

it('同一天可在同一表单中添加多个项目并汇总当日工时', async () => {
  renderView()
  await screen.findByText('完成设计')
  fireEvent.click(screen.getByRole('button', { name: 'labor.add' }))
  expect(screen.getByText('laborReport.multiProjectHint')).toBeTruthy()
  fireEvent.change(screen.getAllByLabelText('labor.project')[0]!, { target: { value: 'P1' } })
  fireEvent.change(screen.getAllByLabelText('labor.hours')[0]!, { target: { value: '3' } })
  fireEvent.change(screen.getAllByLabelText('labor.description')[0]!, { target: { value: '上午项目' } })
  fireEvent.click(screen.getByRole('button', { name: 'laborReport.addProject' }))
  expect(screen.getAllByLabelText('labor.project')).toHaveLength(2)
  expect(inputValue('labor.project', 1)).toBe('P2')
  fireEvent.change(screen.getAllByLabelText('labor.hours')[1]!, { target: { value: '5' } })
  fireEvent.change(screen.getAllByLabelText('labor.description')[1]!, { target: { value: '下午项目' } })
  expect(document.body.textContent).toContain('laborReport.dayTotal(8.00,2)')
  fireEvent.click(screen.getByRole('button', { name: 'registration.save' }))
  await waitFor(() => { expect(mocks.saveLabor).toHaveBeenCalledTimes(2) })
  expect(mocks.saveLabor.mock.calls[0]?.slice(0, 3)).toEqual(['P1', undefined, {
    work_date: '2026-12-21', hours: '3', work_type: 'direct', description: '上午项目',
  }])
  expect(mocks.saveLabor.mock.calls[1]?.slice(0, 3)).toEqual(['P2', undefined, {
    work_date: '2026-12-21', hours: '5', work_type: 'direct', description: '下午项目',
  }])
  expect(await screen.findByText('上午项目')).toBeTruthy()
  expect(screen.getByText('下午项目')).toBeTruthy()
  expect(document.body.textContent).toContain('laborReport.dayTotal(8.00,2)')
})

it('编辑已有工时并提交更新请求', async () => {
  renderView()
  await screen.findByText('完成设计')
  fireEvent.click(screen.getByRole('button', { name: 'labor.edit 2026-12-20' }))
  expect(inputValue('labor.hours')).toBe('8')
  expect(inputDisabled('labor.project')).toBe(true)
  fireEvent.change(screen.getAllByLabelText('labor.hours')[0]!, { target: { value: '7.5' } })
  fireEvent.change(screen.getAllByLabelText('labor.description')[0]!, { target: { value: '完成设计（修订）' } })
  fireEvent.click(screen.getByRole('button', { name: 'registration.save' }))
  await waitFor(() => {
    expect(mocks.saveLabor).toHaveBeenCalledWith('P1', 11, {
      work_date: '2026-12-20', hours: '7.5', work_type: 'direct', description: '完成设计（修订）',
    }, expect.any(AbortSignal))
  })
  expect(await screen.findByText('完成设计（修订）')).toBeTruthy()
})

it('二次确认后删除工时并刷新记录列表', async () => {
  renderView()
  await screen.findByText('评审会议')
  fireEvent.click(screen.getByRole('button', { name: 'labor.removeItem 2026-12-18' }))
  const row = screen.getByText('评审会议').closest('tr')
  if (row === null) throw new Error('missing row')
  fireEvent.click(within(row).getByRole('button', { name: 'laborReport.deleteAction' }))
  await waitFor(() => {
    expect(mocks.deleteLabor).toHaveBeenCalledWith('P2', 12, expect.any(AbortSignal))
  })
  expect((await screen.findByRole('status')).textContent).toBe('laborReport.deleted')
  await waitFor(() => { expect(screen.queryByText('评审会议')).toBeNull() })
})
