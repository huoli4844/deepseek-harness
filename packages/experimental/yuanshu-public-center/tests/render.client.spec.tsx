// @vitest-environment jsdom
/** 公共中心界面渲染测试：我的工作的加载、筛选、跳转、占位符与只读边界，不调用真实后台。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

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

import { MyWorkPanel } from '../src/client/MyWorkPanel.tsx'
import {
  deniedMyWorkSnapshot,
  emptyMyWorkSnapshot,
  readyMyWorkSnapshot,
} from './fixtures.client.ts'

afterEach(cleanup)

it('我的工作概览展示岗位、简报与里程碑，并可切换到工作台事项筛选与详情', async () => {
  const onOpenWorkbench = vi.fn(() => true)
  render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }} onOpenWorkbench={onOpenWorkbench} />)
  expect(await screen.findByText('项目经理')).toBeTruthy()
  expect(screen.getByText('M1 样件验证')).toBeTruthy()
  expect(screen.getByText('3')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '全部 2' })).toBeNull()

  fireEvent.click(screen.getByRole('tab', { name: '工作台事项' }))
  expect(screen.getByRole('button', { name: '全部 2' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '风险 1' }))
  expect(screen.queryByRole('button', { name: /确认样件评审计划/u })).toBeNull()
  expect(screen.getAllByText('交付延期风险').length).toBeGreaterThan(0)
  expect(screen.getByText('R-001')).toBeTruthy()
  expect(screen.getAllByText('open').length).toBeGreaterThan(0)

  fireEvent.click(screen.getByRole('button', { name: '任务 1' }))
  expect(await screen.findByRole('heading', { name: '确认样件评审计划' })).toBeTruthy()
  expect(screen.queryAllByText('交付延期风险')).toHaveLength(0)

  fireEvent.click(screen.getByRole('tab', { name: '本机待办' }))
  expect(screen.getByTestId('local-todos-card')).toBeTruthy()

  fireEvent.click(screen.getByRole('tab', { name: '概览' }))
  fireEvent.click(screen.getByRole('button', { name: '打开财务工作台' }))
  expect(onOpenWorkbench).toHaveBeenCalledWith('yuanshu-finance-center')
})

it('我的工作概览展示待我决策、岗位工作方法、项目数量与工作台事项，并支持指标卡与快捷入口跳转', async () => {
  const onOpenWorkbench = vi.fn(() => true)
  render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }} onOpenWorkbench={onOpenWorkbench} />)
  expect(await screen.findByRole('heading', { name: '待我决策' })).toBeTruthy()
  expect(screen.getByText('AR-2026-0013 待检待入库')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '岗位工作方法' })).toBeTruthy()
  expect(screen.getByText('生成催货计划')).toBeTruthy()
  expect(screen.getByText('我的项目')).toBeTruthy()
  expect(screen.getByText('20')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '我的日报' })).toBeTruthy()
  expect(screen.getByText('完成我的工作日报接入')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '我的周报' })).toBeTruthy()
  expect(screen.getByText('完成工作台改造')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '工作台事项' })).toBeTruthy()
  expect(screen.getByText('交付延期风险')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /交付延期风险/u }))
  expect(screen.getByRole('heading', { name: '交付延期风险' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '概览' }))
  fireEvent.click(screen.getByRole('button', { name: '查看工作事项（2）' }))
  expect(screen.getByRole('button', { name: '全部 2' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('tab', { name: '概览' }))
  fireEvent.click(screen.getByRole('button', { name: '打开财务工作台' }))
  expect(onOpenWorkbench).toHaveBeenCalledWith('yuanshu-finance-center')
})

it('目标工作台不可用时我的工作给出说明而不是抛出异常', async () => {
  const first = render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }} onOpenWorkbench={() => false} />)
  await screen.findByText('项目经理')
  fireEvent.click(screen.getByRole('button', { name: '打开质量工作台' }))
  expect(await screen.findByText(/未能打开质量工作台/u)).toBeTruthy()
  first.unmount()

  render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }} />)
  await screen.findByText('项目经理')
  fireEvent.click(screen.getByRole('button', { name: '打开采购工作台' }))
  expect(await screen.findByText(/未能打开采购工作台/u)).toBeTruthy()
})

it('我的工作受限与空数据分别显示受限说明和占位来源，不显示伪造数值', async () => {
  const { unmount } = render(<MyWorkPanel source={{ load: async () => deniedMyWorkSnapshot() }} />)
  expect(await screen.findAllByText(/读取权限受限/u)).not.toHaveLength(0)
  expect(screen.queryByText('0')).toBeNull()
  unmount()

  render(<MyWorkPanel source={{ load: async () => emptyMyWorkSnapshot() }} />)
  expect(await screen.findAllByText('— — —')).not.toHaveLength(0)
  expect(screen.getAllByText(/来源：岗位档案/u).length).toBeGreaterThan(0)
})
