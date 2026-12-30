// @vitest-environment jsdom
/** 公共中心界面渲染测试：我的工作的加载、筛选、跳转、占位符与只读边界，不调用真实后台。 */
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
    load: async () => ({
      days: { '2026-12-29': 'submitted' },
      months: ['2026-11', '2026-12', '2027-01'],
      weeks: {
        '2026-11-30': 'missing', '2026-12-07': 'submitted', '2026-12-14': 'submitted',
        '2026-12-21': 'submitted', '2026-12-28': 'draft', '2027-01-04': 'submitted',
      },
    }),
  }),
}))

vi.mock('../src/client/work-calendar-report-editor-source.ts', () => ({
  createLiveWorkCalendarReportEditorSource: () => ({
    loadDaily: async (date: string) => date === '2026-12-30' || date === '2026-12-29'
      ? {
        work_date: date, status: 'submitted', version: 2, evidence_refs: [], submitted_at: '2026-12-29T10:30:00+08:00',
        completed_work: '已完成日报内容', in_progress_work: '', planned_work: '', issues_and_risks: '', need_support: '',
      } : null,
    saveDaily: vi.fn(),
    loadWeekly: async (weekStart: string) => ({
      weekStart, periodStart: weekStart, periodEnd: '2027-01-03', status: 'submitted',
      submittedAt: '2026-12-24T15:56:07+08:00',
      draft: { progress_summary: '已完成周报摘要', completed_work: '', planned_work: '', issues_and_risks: '', need_support: '' },
    }),
    saveWeekly: vi.fn(),
  }),
}))

import { MyWorkPanel } from '../src/client/MyWorkPanel.tsx'
import {
  deniedMyWorkSnapshot,
  emptyMyWorkSnapshot,
  readyMyWorkSnapshot,
} from './fixtures.client.ts'

afterEach(cleanup)

it('我的工作概览展示问候、岗位、决策、工作记录与里程碑，并可切换本机待办', async () => {
  const onOpenWorkbench = vi.fn(() => true)
  render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }} onOpenWorkbench={onOpenWorkbench} />)
  expect(await screen.findByRole('heading', { name: '下午好，李经理' })).toBeTruthy()
  expect(screen.getAllByText('项目经理').length).toBeGreaterThan(0)
  expect(screen.getByText(/部门 · 项目管理部 · 2 个项目/u)).toBeTruthy()
  expect(screen.getByText('可访问项目').textContent).toContain('20')
  expect(screen.getByRole('heading', { name: '待我决策' })).toBeTruthy()
  expect(screen.getByText('AR-2026-0013 待检待入库')).toBeTruthy()
  expect(screen.getByText('核验到货数量并完成检验入库')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '工作记录' })).toBeTruthy()
  expect(screen.getByText(/完成我的工作日报接入/u)).toBeTruthy()
  expect(screen.getByText(/完成工作台改造/u)).toBeTruthy()
  expect(screen.getByText('M1 样件验证')).toBeTruthy()
  expect(screen.getAllByText('今日待办').length).toBeGreaterThan(0)
  expect(screen.queryByRole('heading', { name: '工作台事项' })).toBeNull()
  expect(screen.queryByRole('heading', { name: '岗位与范围' })).toBeNull()
  expect(screen.queryByRole('heading', { name: '快捷入口' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '前往经营工作台' }))
  expect(onOpenWorkbench).toHaveBeenCalledWith('yuanshu-executive-center')

  fireEvent.click(screen.getByRole('tab', { name: '待办汇总' }))
  expect((await screen.findAllByText('本机待办事项')).length).toBeGreaterThan(0)
})

it('我的工作概览不再重复展示侧栏快捷入口与岗位卡片，保留工作记录摘要', async () => {
  render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }} onOpenWorkbench={() => true} />)
  expect(await screen.findByRole('heading', { name: '下午好，李经理' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '工作记录' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '我的日报' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '我的周报' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '快捷入口' })).toBeNull()
  expect(screen.queryByRole('heading', { name: '岗位与范围' })).toBeNull()
  expect(screen.queryByRole('button', { name: /交付延期风险/u })).toBeNull()
})

it('工作日历页签展示月视图、工作台里程碑与日报周报提交状态', async () => {
  render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }} onOpenWorkbench={() => true} />)
  expect(await screen.findByRole('heading', { name: '下午好，李经理' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '工作日历' }))
  expect(await screen.findByRole('region', { name: '工作日历' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '2026 年 12 月' })).toBeTruthy()
  expect(screen.getByRole('grid', { name: '2026年12月' })).toBeTruthy()
  expect(screen.getAllByText('M1 样件验证').length).toBeGreaterThan(0)
  expect(await screen.findByText('日报 已提交')).toBeTruthy()
  expect(screen.getByText('周报 草稿')).toBeTruthy()
  const dailyButton = screen.getByRole('button', { name: '日报 2026-12-30' })
  expect(dailyButton.textContent).toContain('未提交')
  expect(dailyButton.textContent).toContain('新建日报')
  const weeklyButton = screen.getByRole('button', { name: '周报 2026-12-28' })
  expect(weeklyButton.textContent).toContain('草稿')
  expect(weeklyButton.textContent).toContain('查看 / 编辑')
  expect(screen.getByRole('button', { name: '新建日程' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '日报 已提交' }))
  expect(await screen.findByRole('dialog', { name: '日报 · 2026-12-29' })).toBeTruthy()
  expect(await screen.findByText('已完成日报内容')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '关闭' }))
  fireEvent.click(screen.getByRole('button', { name: '周报 草稿' }))
  expect(await screen.findByRole('dialog', { name: '周报 · 2026-12-28 至 2027-01-03' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '关闭' }))

  fireEvent.click(screen.getByRole('button', { name: '日报 2026-12-28' }))
  expect(await screen.findByRole('dialog', { name: '日报 · 2026-12-28' })).toBeTruthy()
  expect(await screen.findByLabelText('今日完成')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '关闭' }))
  fireEvent.click(screen.getByRole('button', { name: '周报 2026-12-28' }))
  expect(await screen.findByRole('dialog', { name: '周报 · 2026-12-28 至 2027-01-03' })).toBeTruthy()
  expect(await screen.findByText('已完成周报摘要')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '关闭' }))
})

it('未启用经营工作台与项目工作台时隐藏相关概览区块与日历工作台事项', async () => {
  const { unmount } = render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }}
    availablePanels={['yuanshu-my-work']} onOpenWorkbench={() => true} />)
  expect(await screen.findByRole('heading', { name: '今日工作概览' })).toBeTruthy()
  expect(screen.getByText('公共中心 · 我的工作')).toBeTruthy()
  expect(screen.queryByText(/项目工作台 · 我的工作/u)).toBeNull()
  expect(screen.queryByRole('heading', { name: '待我决策' })).toBeNull()
  expect(screen.queryByRole('heading', { name: '今日简报' })).toBeNull()
  expect(screen.queryByRole('heading', { name: '近期里程碑' })).toBeNull()
  expect(screen.queryByText('可访问项目')).toBeNull()
  expect(screen.queryByText(/AR-2026-0013/u)).toBeNull()
  expect(screen.getByRole('heading', { name: '工作记录' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '工作日历' }))
  expect(await screen.findByRole('region', { name: '工作日历' })).toBeTruthy()
  expect(screen.queryByText('M1 样件验证')).toBeNull()
  unmount()

  render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }}
    availablePanels={['yuanshu-my-work', 'yuanshu-executive-center', 'yuanshu-project-management']}
    onOpenWorkbench={() => true} />)
  expect(await screen.findByRole('heading', { name: '下午好，李经理' })).toBeTruthy()
  expect(screen.getByText('项目工作台 · 我的工作')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '待我决策' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '今日简报' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '近期里程碑' })).toBeTruthy()
  expect(screen.getByText('可访问项目').textContent).toContain('20')
})

it('目标工作台不可用时我的工作给出说明而不是抛出异常', async () => {
  const first = render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }} onOpenWorkbench={() => false} />)
  await screen.findByRole('heading', { name: '下午好，李经理' })
  fireEvent.click(screen.getByRole('button', { name: '前往经营工作台' }))
  expect(await screen.findByText(/未能打开经营工作台/u)).toBeTruthy()
  first.unmount()

  render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }} />)
  await screen.findByRole('heading', { name: '下午好，李经理' })
  fireEvent.click(screen.getByRole('button', { name: '前往经营工作台' }))
  expect(await screen.findByText(/未能打开经营工作台/u)).toBeTruthy()
})

it('我的工作渲染其他插件注册的扩展区块，并提供刷新与主面板跳转能力', async () => {
  let loads = 0
  const onOpenPanel = vi.fn((panelId: string) => panelId === 'yuanshu-procurement-center')
  const contributions: readonly MyWorkContributionEntry[] = [
    {
      id: 'procurement-pending', title: '采购待办', placement: 'main', order: 10,
      component: ({ refresh, openPanel }: { readonly refresh: () => void; readonly openPanel: (panelId: string) => boolean }) => (
        <>
          <button type="button" onClick={refresh}>刷新采购待办</button>
          <button type="button" onClick={() => { openPanel('yuanshu-procurement-center') }}>打开采购待办</button>
        </>
      ),
    },
    {
      id: 'hidden-pending', title: '无权限待办', placement: 'side', order: 5, visible: () => false,
      component: () => <span>不应显示</span>,
    },
  ]
  const service = {
    register: () => () => {},
    getSnapshot: () => contributions,
    subscribe: () => () => {},
  }
  render(<MyWorkPanel contributionService={service} onOpenPanel={onOpenPanel}
    source={{ load: async () => { loads += 1; return readyMyWorkSnapshot() } }} />)
  expect(await screen.findByRole('heading', { name: '采购待办' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '无权限待办' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '刷新采购待办' }))
  await waitFor(() => { expect(loads).toBeGreaterThan(1) })
  fireEvent.click(screen.getByRole('button', { name: '打开采购待办' }))
  expect(onOpenPanel).toHaveBeenCalledWith('yuanshu-procurement-center')
})

it('插件待办在概览统一渲染，并在待办汇总页支持插件筛选、搜索与点击跳转', async () => {
  const onOpenPanel = vi.fn((panelId: string) =>
    panelId === 'yuanshu-procurement-center' || panelId === 'yuanshu-quality-center')
  const contributions: readonly MyWorkContributionEntry[] = [
    {
      id: 'procurement-pending', title: '采购待办', placement: 'main', order: 20,
      items: {
        panelId: 'yuanshu-procurement-center',
        openLabel: '打开采购工作台',
        load: async () => ({
          state: 'ready',
          items: [{ id: 'order:1', title: 'PO-MINE', status: '已确认', summary: '供应商甲', meta: '我负责的采购订单' }],
          summary: '1 项 · 暂无临期或逾期',
        }),
      },
    },
    {
      id: 'quality-pending', title: '质量待办', placement: 'main', order: 21,
      items: {
        panelId: 'yuanshu-quality-center',
        openLabel: '打开质量工作台',
        load: async () => ({
          state: 'ready',
          items: [{ id: 'inspection:1', title: 'INSP-ME', status: '待检验', summary: '来料检验', meta: '待我检验' }],
          summary: '1 项 · 暂无临期或逾期',
        }),
      },
    },
  ]
  const service = { register: () => () => {}, getSnapshot: () => contributions, subscribe: () => () => {} }
  render(<MyWorkPanel contributionService={service} onOpenPanel={onOpenPanel}
    source={{ load: async () => readyMyWorkSnapshot() }} />)
  expect(await screen.findByRole('heading', { name: '待办摘要' })).toBeTruthy()
  expect(await screen.findByText('PO-MINE')).toBeTruthy()
  expect(screen.getByText('INSP-ME')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /PO-MINE/u }))
  expect(onOpenPanel).toHaveBeenCalledWith('yuanshu-procurement-center')
  fireEvent.click(screen.getByRole('button', { name: '查看全部待办' }))
  expect(await screen.findByText('事项列表')).toBeTruthy()
  expect(await screen.findByRole('button', { name: /^全部事项/u })).toBeTruthy()
  expect(await screen.findByRole('button', { name: '采购' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '质量' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '采购' }))
  expect(screen.queryByText('INSP-ME')).toBeNull()
  expect(screen.getAllByText('PO-MINE').length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: '全部类型' }))
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'INSP' } })
  expect(screen.getAllByText('INSP-ME').length).toBeGreaterThan(0)
  expect(screen.queryByText('PO-MINE')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '办理 INSP-ME' }))
  expect(onOpenPanel).toHaveBeenCalledWith('yuanshu-quality-center')
})

it('我的工作受限与空数据分别显示受限说明和占位，不显示伪造数值', async () => {
  const { unmount } = render(<MyWorkPanel source={{ load: async () => deniedMyWorkSnapshot() }} />)
  expect(await screen.findAllByText(/读取权限受限/u)).not.toHaveLength(0)
  expect(screen.queryByText('0')).toBeNull()
  unmount()

  render(<MyWorkPanel source={{ load: async () => emptyMyWorkSnapshot() }} />)
  expect(await screen.findByRole('heading', { name: '今日工作概览' })).toBeTruthy()
  expect(screen.getByText('当前没有待决策事项')).toBeTruthy()
  expect(screen.getByText('今日暂无简报事项')).toBeTruthy()
  expect(screen.getByText('当前没有近期里程碑')).toBeTruthy()
})
