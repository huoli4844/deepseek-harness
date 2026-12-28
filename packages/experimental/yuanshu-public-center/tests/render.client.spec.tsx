// @vitest-environment jsdom
/** 公共中心界面渲染测试：加载、筛选、搜索分页、跳转、占位符与只读边界，不调用真实后台。 */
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
import { OrganizationPanel } from '../src/client/OrganizationPanel.tsx'
import { ProfilePanel } from '../src/client/ProfilePanel.tsx'
import type { OrganizationSource } from '../src/client/organization-model.ts'
import {
  deniedMyWorkSnapshot,
  deniedProfileSnapshot,
  emptyMyWorkSnapshot,
  emptyProfileSnapshot,
  readyDepartments,
  readyDirectory,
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
  const loadDirectory = vi.fn<OrganizationSource['loadDirectory']>(async () => ({ state: 'ready' as const, data: readyDirectory() }))
  const source: OrganizationSource = { loadDepartments, loadDirectory }
  return { source, loadDepartments, loadDirectory }
}

it('组织架构展示紧凑统计与部门人员树，并展示所点选人员的属性信息', async () => {
  const { source } = organizationSource()
  render(<OrganizationPanel source={source} />)
  expect(await screen.findByText('2 个')).toBeTruthy()
  expect(screen.getByText('未匹配部门')).toBeTruthy()
  expect(screen.getByRole('button', { name: /^未匹配到部门/u })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^项目管理部/u })).toBeNull()
  expect(screen.queryByRole('button', { name: /^周伟/u })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '展开 少仕制造有限公司' }))
  fireEvent.click(screen.getByRole('button', { name: '展开 项目管理部' }))
  expect(screen.getByRole('button', { name: /^周伟/u })).toBeTruthy()
  expect(screen.getByRole('button', { name: /^高静/u })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /^周伟/u }))
  expect(await screen.findByRole('heading', { name: '人员信息' })).toBeTruthy()
  expect(screen.getAllByText('zhouwei').length).toBeGreaterThan(0)
  expect(screen.getByText('zhou@example.com')).toBeTruthy()
  expect(screen.getByText('13800000000')).toBeTruthy()
  expect(screen.getByText('项目经理')).toBeTruthy()
  expect(screen.getAllByText('项目管理部').length).toBeGreaterThan(0)
  expect(screen.queryByRole('button', { name: /编辑/u })).toBeNull()
  expect(screen.queryByRole('button', { name: /删除/u })).toBeNull()
})

it('组织架构输入框支持按人员账号、部门名称快速搜索并可清空', async () => {
  const { source } = organizationSource()
  render(<OrganizationPanel source={source} />)
  const input = await screen.findByLabelText('搜索组织架构')
  fireEvent.change(input, { target: { value: 'zhouwei' } })
  expect(screen.getByRole('button', { name: /^周伟/u })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^高静/u })).toBeNull()
  expect(screen.queryByRole('button', { name: /^未匹配到部门/u })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /^周伟/u }))
  expect(await screen.findByText('zhou@example.com')).toBeTruthy()

  fireEvent.change(input, { target: { value: '项目管理' } })
  expect(screen.getByRole('button', { name: /^项目管理部/u })).toBeTruthy()
  expect(screen.getByRole('button', { name: /^周伟/u })).toBeTruthy()

  fireEvent.change(input, { target: { value: '没有结果' } })
  expect(await screen.findByText('未找到匹配的部门或人员')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '清空' }))
  expect(screen.getByRole('button', { name: /^少仕制造有限公司/u })).toBeTruthy()
})

it('部门节点展示负责人与成员口径，未匹配人员归入根节点并可查看属性', async () => {
  const { source } = organizationSource()
  render(<OrganizationPanel source={source} />)
  await screen.findByRole('button', { name: /^少仕制造有限公司/u })
  fireEvent.click(screen.getByRole('button', { name: /^少仕制造有限公司/u }))
  expect(await screen.findByText('张总')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '部门信息' })).toBeTruthy()
  expect(screen.getByText('部门负责人')).toBeTruthy()
  expect(screen.getByText('直属成员数')).toBeTruthy()
  expect(screen.getByText('包含下级成员数')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '展开 少仕制造有限公司' }))
  fireEvent.click(screen.getByRole('button', { name: /^项目管理部/u }))
  expect(await screen.findByText('陈经理')).toBeTruthy()
  expect(screen.getByText('上级部门：少仕制造有限公司')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: '展开 未匹配到部门' }))
  fireEvent.click(screen.getByRole('button', { name: /^刘洋/u }))
  expect(await screen.findByText('质量专员')).toBeTruthy()
  expect(screen.getAllByText('未匹配到部门').length).toBeGreaterThan(1)
})

it('组织架构受限与失败分别说明，不伪造部门人员或数量', async () => {
  const denied: OrganizationSource = {
    loadDepartments: vi.fn(async () => ({ state: 'denied' as const })),
    loadDirectory: vi.fn(async () => ({ state: 'failure' as const })),
  }
  const first = render(<OrganizationPanel source={denied} />)
  expect(await screen.findAllByText(/读取权限受限/u)).not.toHaveLength(0)
  expect(screen.queryByText('周伟')).toBeNull()
  expect(screen.queryByText('0 人')).toBeNull()
  first.unmount()

  const partial: OrganizationSource = {
    loadDepartments: vi.fn(async () => ({ state: 'ready' as const, data: readyDepartments() })),
    loadDirectory: vi.fn(async () => ({ state: 'denied' as const })),
  }
  render(<OrganizationPanel source={partial} />)
  expect(await screen.findByText(/组织成员读取权限受限/u)).toBeTruthy()
  expect(screen.getByRole('button', { name: /^少仕制造有限公司/u })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^周伟/u })).toBeNull()
  expect(screen.queryByText('3 人')).toBeNull()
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
