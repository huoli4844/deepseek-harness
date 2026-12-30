// @vitest-environment jsdom
/** 工作日历待办与日报新建测试：展示插件待办、本机待办截止事项并支持跳转办理。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { MyWorkContributionEntry } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => {
  const { PluginWorkItems } = await import('../../yuanshu-platform-core/src/client/shared/PluginWorkItems.tsx')
  return {
    PluginWorkItems,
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
    TodosCard: () => <div data-testid="local-todos-card">本机待办卡片</div>,
    fetchTodos: async () => [{
      id: 'local-1', title: '本机待办事项', dueAt: '2026-12-30', note: null, done: false,
      remindedAt: null, createdAt: '2026-12-29', updatedAt: '2026-12-29',
    }],
    patchTodo: async () => undefined,
    deleteTodo: async () => true,
    workbenchChinese: {},
    isHangyuTenant: () => false,
    calendarToday: () => new Date(2026, 11, 30),
    isoOf: (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
    CalendarItemForm: () => null,
    WorkbenchModal: ({ title, children }: { readonly title?: string; readonly children?: import('react').ReactNode }) => (
      <div role="dialog" aria-label={title}>{children}</div>
    ),
    useCalendarItems: () => ({
      allItems: [], legacyPresent: false, calendars: [{ id: 1, name: '工作日历', isDefault: true }],
      loading: false, busy: false, uncertain: false, error: '', notice: '', form: undefined, draft: {},
      setDraft: vi.fn(), openAdd: vi.fn(), openEdit: vi.fn(), closeForm: vi.fn(), saveItem: vi.fn(), removeItem: vi.fn(),
    }),
  }
})

vi.mock('../src/client/work-calendar-report-source.ts', () => ({
  createLiveWorkCalendarReportSource: () => ({
    load: async () => ({ days: {}, months: ['2026-12'], weeks: {} }),
  }),
}))

vi.mock('../src/client/work-calendar-report-editor-source.ts', () => ({
  createLiveWorkCalendarReportEditorSource: () => ({
    loadDaily: async () => null,
    saveDaily: vi.fn(),
    loadWeekly: async () => null,
    saveWeekly: vi.fn(),
  }),
}))

import { MyWorkPanel } from '../src/client/MyWorkPanel.tsx'
import { WorkReportModal } from '../src/client/components/WorkReportModal.tsx'
import { readyMyWorkSnapshot } from './fixtures.client.ts'

afterEach(cleanup)

it('工作日历报告弹窗支持新建并提交日报', async () => {
  const saveDaily = vi.fn(async (_date: string, _record: unknown, draft: { completed_work: string }) => ({
    work_date: '2026-12-31', status: 'submitted' as const, version: 1, evidence_refs: [],
    completed_work: draft.completed_work, in_progress_work: '', planned_work: '', issues_and_risks: '', need_support: '',
    submitted_at: '2026-12-31T10:00:00+08:00',
  }))
  const onSaved = vi.fn()
  const onClose = vi.fn()
  render(<WorkReportModal target={{ kind: 'daily', date: '2026-12-31' }} onClose={onClose} onSaved={onSaved}
    editorSource={{ loadDaily: async () => null, saveDaily, loadWeekly: async () => null, saveWeekly: vi.fn() }} />)
  expect(await screen.findByRole('dialog', { name: '日报 · 2026-12-31' })).toBeTruthy()
  fireEvent.change(screen.getByLabelText('今日完成'), { target: { value: '完成新日报' } })
  fireEvent.click(screen.getByRole('button', { name: '提交日报' }))
  await waitFor(() => { expect(saveDaily).toHaveBeenCalled() })
  expect(saveDaily).toHaveBeenCalledWith('2026-12-31', null,
    expect.objectContaining({ completed_work: '完成新日报' }), 'submitted', expect.anything())
  expect(onSaved).toHaveBeenCalled()
  expect(onClose).toHaveBeenCalled()
})

it('工作日历展示插件待办与本机待办截止事项，点击插件待办可进入对应工作台', async () => {
  const contributions: readonly MyWorkContributionEntry[] = [{
    id: 'quality-pending', title: '质量待办', placement: 'main', order: 1,
    items: {
      panelId: 'yuanshu-quality-center', openLabel: '打开质量工作台',
      load: async () => ({
        state: 'ready', items: [{ id: 'q1', title: '待办事项A', status: '待检验', dueDate: '2026-12-30' }],
      }),
    },
  }]
  const service = { register: () => () => {}, getSnapshot: () => contributions, subscribe: () => () => {} }
  const onOpenPanel = vi.fn(() => true)
  render(<MyWorkPanel contributionService={service} onOpenPanel={onOpenPanel}
    source={{ load: async () => readyMyWorkSnapshot() }} onOpenWorkbench={() => true} />)
  await screen.findByRole('heading', { name: '下午好，李经理' })
  fireEvent.click(screen.getByRole('tab', { name: '工作日历' }))
  expect(await screen.findByRole('region', { name: '工作日历' })).toBeTruthy()
  expect(await screen.findAllByText('待办事项A')).not.toHaveLength(0)
  expect(screen.getAllByText('本机待办事项').length).toBeGreaterThan(0)
  fireEvent.click(screen.getAllByRole('button', { name: /待办事项A/u })[0]!)
  expect(onOpenPanel).toHaveBeenCalledWith('yuanshu-quality-center')
})
