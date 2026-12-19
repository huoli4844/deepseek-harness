// @vitest-environment jsdom
/** 任务与待办面板渲染测试：双视图切换、工作台事项筛选与详情、状态说明与真实空态，不访问真实网络。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { WorkbenchHomeSnapshot, WorkbenchTasksSource } from '../src/client/model.ts'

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
  TodosCard: () => <div data-testid="local-todos-card">本机待办卡片</div>,
  workbenchChinese: {},
  isHangyuTenant: () => false,
}))

import { Panel } from '../src/client/panel.tsx'

const SNAPSHOT: WorkbenchHomeSnapshot = {
  name: '少仕制造运营工作台',
  items: [
    {
      kind: 'risk',
      id: 1,
      title: '采购交付延期',
      code: 'R-001',
      project: 'PRJ-007',
      owner: '采购部',
      deadline: '2026-12-22',
      status: 'open',
    },
    { kind: 'task', id: 2, title: '确认备选供应商计划', project: 'PRJ-007', owner: '项目经理' },
  ],
}

function sourceOf(snapshot: WorkbenchHomeSnapshot): WorkbenchTasksSource {
  return { load: async () => ({ state: 'ready', snapshot }) }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('默认展示工作台事项、类别计数、状态标签与详情字段，并保留来源与聚合边界说明', async () => {
  render(<Panel source={sourceOf(SNAPSHOT)} />)
  expect(await screen.findByRole('heading', { name: '采购交付延期' })).toBeTruthy()
  expect(screen.getByRole('tab', { name: '工作台事项' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('button', { name: '全部 2' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '风险 1' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '任务 1' })).toBeTruthy()
  expect(screen.getByText('共 2 条，当前筛选 2 条')).toBeTruthy()
  expect(screen.getByText('岗位工作台投影：少仕制造运营工作台')).toBeTruthy()
  expect(screen.getByText('来源：岗位工作台投影 A')).toBeTruthy()
  expect(screen.getAllByText('open').length).toBeGreaterThan(0)
  expect(screen.getAllByText('— — —').length).toBeGreaterThan(0)
})

it('支持关键词过滤、类别筛选、选中详情切换与筛选空态', async () => {
  render(<Panel source={sourceOf(SNAPSHOT)} />)
  await screen.findByRole('heading', { name: '采购交付延期' })

  fireEvent.click(screen.getByRole('button', { name: /确认备选供应商计划/u }))
  expect(screen.getByRole('heading', { name: '确认备选供应商计划' })).toBeTruthy()
  expect(screen.getByText('共 2 条，当前筛选 2 条')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '风险 1' }))
  expect(screen.getByRole('heading', { name: '采购交付延期' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /确认备选供应商计划/u })).toBeNull()
  expect(screen.getByText('共 2 条，当前筛选 1 条')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '全部 2' }))
  fireEvent.change(screen.getByLabelText('关键词'), { target: { value: '不存在' } })
  expect(screen.getByText('当前筛选条件下没有符合条件的工作台事项，可调整类别或关键词。')).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '采购交付延期' })).toBeNull()
})

it('本机待办视图复用 TodosCard，并可切回工作台事项', async () => {
  render(<Panel source={sourceOf(SNAPSHOT)} />)
  await screen.findByRole('heading', { name: '采购交付延期' })
  fireEvent.click(screen.getByRole('tab', { name: '本机待办' }))
  expect(screen.getByTestId('local-todos-card')).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '采购交付延期' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '工作台事项' }))
  expect(await screen.findByRole('heading', { name: '采购交付延期' })).toBeTruthy()
})

it('投影为空时显示真实空态，不展示伪造事项', async () => {
  render(<Panel source={sourceOf({ name: '', items: [] })} />)
  expect(await screen.findByText('当前岗位工作台投影未返回风险或任务事项；此处只展示宿主投影实际返回的数据，不补造事项。'))
    .toBeTruthy()
  expect(screen.queryByRole('heading')).toBeNull()
  expect(screen.queryByRole('button', { name: /采购交付延期/u })).toBeNull()
})

it('如实展示加载、未登录、无权限与读取失败状态，并支持重新读取', async () => {
  const pending = new Promise<never>(() => undefined)
  const loadingSource: WorkbenchTasksSource = { load: () => pending }
  const first = render(<Panel source={loadingSource} />)
  expect(screen.getByText('正在读取工作台事项……')).toBeTruthy()
  first.unmount()

  const login = render(<Panel source={{ load: async () => ({ state: 'login-required' }) }} />)
  expect(await screen.findByText('未登录或登录已失效，请先登录后再查看工作台事项。')).toBeTruthy()
  login.unmount()

  const loadDenied = vi.fn(async () => ({ state: 'denied' as const }))
  const denied = render(<Panel source={{ load: loadDenied }} />)
  expect(await screen.findByText('当前账号无权读取工作台事项，请联系管理员开通权限。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '重新读取' }))
  expect(loadDenied).toHaveBeenCalledTimes(2)
  denied.unmount()

  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  const loadFailed = vi.fn(async () => { throw new Error('offline') })
  render(<Panel source={{ load: loadFailed }} />)
  expect(await screen.findByText('工作台事项读取失败，请稍后刷新重试。')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '重新读取' }))
  expect(loadFailed).toHaveBeenCalledTimes(2)
  expect(errors).toHaveBeenCalled()
})
