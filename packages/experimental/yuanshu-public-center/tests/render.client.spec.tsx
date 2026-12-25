// @vitest-environment jsdom
/** 公共中心界面渲染测试：加载、筛选、搜索分页、跳转、占位符与只读边界，不调用真实后台。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
import { OrganizationPanel } from '../src/client/OrganizationPanel.tsx'
import { ProfilePanel } from '../src/client/ProfilePanel.tsx'
import type { OrganizationMemberQuery, OrganizationSource } from '../src/client/organization-model.ts'
import {
  deniedMyWorkSnapshot,
  deniedProfileSnapshot,
  emptyMyWorkSnapshot,
  emptyProfileSnapshot,
  readyDepartments,
  readyMemberPage,
  readyMyWorkSnapshot,
  readyProfileSnapshot,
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

it('我的工作概览直接展示优先事项，并支持指标卡与快捷入口跳转', async () => {
  const onOpenWorkbench = vi.fn(() => true)
  render(<MyWorkPanel source={{ load: async () => readyMyWorkSnapshot() }} onOpenWorkbench={onOpenWorkbench} />)
  expect(await screen.findByRole('heading', { name: '优先事项' })).toBeTruthy()
  expect(screen.getByText('交付延期风险')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /交付延期风险/u }))
  expect(screen.getByRole('heading', { name: '交付延期风险' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '概览' }))
  fireEvent.click(screen.getByRole('button', { name: '查看风险事项（1）' }))
  expect(screen.getByRole('button', { name: '风险 1' }).getAttribute('aria-pressed')).toBe('true')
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

function organizationSource() {
  const loadDepartments = vi.fn<OrganizationSource['loadDepartments']>(async () => ({ state: 'ready' as const, data: readyDepartments() }))
  const loadMembers = vi.fn<OrganizationSource['loadMembers']>(async (query: OrganizationMemberQuery) => ({
    state: 'ready' as const,
    data: readyMemberPage(21, query.page),
  }))
  const loadMemberCounts = vi.fn<OrganizationSource['loadMemberCounts']>(async () => ({ state: 'ready' as const, data: new Map([[2, 1]]) }))
  const source: OrganizationSource = { loadDepartments, loadMembers, loadMemberCounts }
  return { source, loadMembers }
}

it('组织架构展示部门树、选中部门负责人与直属人数，成员状态角色只读展示', async () => {
  const { source, loadMembers } = organizationSource()
  render(<OrganizationPanel source={source} />)
  expect(await screen.findByText('张总')).toBeTruthy()
  expect(screen.getByText('部门负责人')).toBeTruthy()
  expect(screen.getByText('直属成员数')).toBeTruthy()
  expect(screen.getAllByText('周伟').length).toBeGreaterThan(0)
  expect(screen.getAllByText('启用').length).toBeGreaterThan(0)
  expect(screen.getAllByText('停用').length).toBeGreaterThan(0)
  expect(screen.getByText(/角色：— — —/u)).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^项目管理部/u })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '展开 少仕制造有限公司' }))
  fireEvent.click(screen.getByRole('button', { name: /^项目管理部/u }))
  expect(await screen.findByText('陈经理')).toBeTruthy()
  await waitFor(() => {
    expect(loadMembers).toHaveBeenLastCalledWith(
      { page: 1, pageSize: 10, keyword: '', departmentId: 2 }, expect.any(AbortSignal))
  })
  expect(screen.getByText('上级部门：少仕制造有限公司')).toBeTruthy()
  expect(screen.getAllByText('1 人').length).toBeGreaterThan(0)
  expect(screen.queryByRole('button', { name: /编辑/u })).toBeNull()
  expect(screen.queryByRole('button', { name: /删除/u })).toBeNull()
  expect(screen.queryByRole('button', { name: /停用/u })).toBeNull()
})

it('组织部门树默认折叠全部层级，展开后显示下级部门并可继续折叠', async () => {
  const { source } = organizationSource()
  render(<OrganizationPanel source={source} />)
  await screen.findByText('张总')
  expect(screen.getByRole('button', { name: /^少仕制造有限公司/u })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^项目管理部/u })).toBeNull()
  const expandRoot = screen.getByRole('button', { name: '展开 少仕制造有限公司' })
  expect(expandRoot.getAttribute('aria-expanded')).toBe('false')
  fireEvent.click(expandRoot)
  expect(screen.getByRole('button', { name: /^项目管理部/u })).toBeTruthy()
  expect(screen.getByRole('button', { name: '收起 少仕制造有限公司' }).getAttribute('aria-expanded')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: '收起 少仕制造有限公司' }))
  expect(screen.queryByRole('button', { name: /^项目管理部/u })).toBeNull()
})

it('组织架构成员分页与关键词搜索交给后台查询，并回到第一页', async () => {
  const { source, loadMembers } = organizationSource()
  render(<OrganizationPanel source={source} />)
  await screen.findByText('周伟')
  expect(loadMembers).toHaveBeenLastCalledWith({ page: 1, pageSize: 10, keyword: '' }, expect.any(AbortSignal))

  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  await waitFor(() => {
    expect(loadMembers).toHaveBeenLastCalledWith({ page: 2, pageSize: 10, keyword: '' }, expect.any(AbortSignal))
  })

  fireEvent.change(screen.getByLabelText('搜索成员'), { target: { value: ' 周 ' } })
  fireEvent.click(screen.getByRole('button', { name: '搜索' }))
  await waitFor(() => {
    expect(loadMembers).toHaveBeenLastCalledWith({ page: 1, pageSize: 10, keyword: '周' }, expect.any(AbortSignal))
  })
  expect(await screen.findByText('当前关键词：周')).toBeTruthy()
})

it('组织架构受限与失败独立说明，不伪造部门数量或成员记录', async () => {
  const source: OrganizationSource = {
    loadDepartments: vi.fn(async () => ({ state: 'denied' as const })),
    loadMemberCounts: vi.fn(async () => ({ state: 'denied' as const })),
    loadMembers: vi.fn(async () => ({ state: 'failure' as const })),
  }
  render(<OrganizationPanel source={source} />)
  expect(await screen.findAllByText(/读取权限受限/u)).not.toHaveLength(0)
  expect(await screen.findByText(/成员列表读取失败/u)).toBeTruthy()
  expect(screen.queryByText('0 人')).toBeNull()
  expect(screen.queryByText('周伟')).toBeNull()
})

it('个人中心展示资料、当前与兼任岗位、租户与权限概览，不提供切换或退出按钮', async () => {
  render(<ProfilePanel source={{ load: async () => readyProfileSnapshot() }} />)
  expect(await screen.findByText('周伟')).toBeTruthy()
  expect(screen.getByText('SH-0052')).toBeTruthy()
  expect(screen.getByText('当前岗位')).toBeTruthy()
  expect(screen.getByText('兼任岗位')).toBeTruthy()
  expect(screen.getByText('负责项目交付与风险跟踪')).toBeTruthy()
  expect(screen.getByText('兼任质量巡检')).toBeTruthy()
  expect(screen.getByText('少仕')).toBeTruthy()
  expect(screen.getByText('100')).toBeTruthy()
  expect(screen.queryByText('procurement.read')).toBeNull()
  expect(screen.queryByRole('button', { name: /切换租户|退出登录/u })).toBeNull()
})

it('个人中心缺失字段显示占位并标来源，权限受限时显示受限说明', async () => {
  const { unmount } = render(<ProfilePanel source={{ load: async () => emptyProfileSnapshot() }} />)
  expect(await screen.findAllByText('— — —')).not.toHaveLength(0)
  expect(screen.getAllByText(/A · 接口就绪 · 待抓样/u).length).toBeGreaterThan(0)
  expect(screen.getAllByText(/来源：工作台档案/u).length).toBeGreaterThan(0)
  unmount()

  render(<ProfilePanel source={{ load: async () => deniedProfileSnapshot() }} />)
  expect(await screen.findAllByText(/读取权限受限/u)).not.toHaveLength(0)
  expect(screen.queryByText('周伟')).toBeNull()
})
