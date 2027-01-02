// @vitest-environment jsdom
/** 组织架构插件界面渲染测试：树形展示、快速搜索、人员属性、部门口径与降级，不调用真实后台。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { OrganizationPanel } from '../src/client/OrganizationPanel.tsx'
import type { OrganizationSource } from '../src/client/organization-model.ts'
import { readyDepartments, readyDirectory } from './fixtures.client.ts'

afterEach(cleanup)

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

it('成员节点与人员详情展示头像图片，无头像成员回退首字', async () => {
  const { source } = organizationSource()
  render(<OrganizationPanel source={source} />)
  await screen.findByText('2 个')
  fireEvent.click(screen.getByRole('button', { name: '展开 少仕制造有限公司' }))
  fireEvent.click(screen.getByRole('button', { name: '展开 项目管理部' }))
  const memberButton = screen.getByRole('button', { name: /^周伟/u })
  const img = memberButton.querySelector('img')
  expect(img?.getAttribute('src')).toBe('https://img.example.cn/zhouwei.png')
  // 无头像成员高静显示首字而非图片
  const gaoxing = screen.getByRole('button', { name: /^高静/u })
  expect(gaoxing.querySelector('img')).toBeNull()
  expect(gaoxing.textContent).toContain('高')
  fireEvent.click(memberButton)
  expect(await screen.findByText('人员信息')).toBeTruthy()
  const imgs = Array.from(document.querySelectorAll('img')).filter(el => el.getAttribute('src') === 'https://img.example.cn/zhouwei.png')
  expect(imgs.length).toBeGreaterThanOrEqual(2)
})

it('无头像人员的详情内容页同样展示首字头像', async () => {
  const { source } = organizationSource()
  render(<OrganizationPanel source={source} />)
  await screen.findByText('2 个')
  fireEvent.click(screen.getByRole('button', { name: '展开 少仕制造有限公司' }))
  fireEvent.click(screen.getByRole('button', { name: '展开 项目管理部' }))
  fireEvent.click(screen.getByRole('button', { name: /^高静/u }))
  expect(await screen.findByText('人员信息')).toBeTruthy()
  // 详情区头部应出现首字头像，且不渲染图片
  const bigAvatar = document.querySelector('div[class*="selectedHeaderPerson"]')
  expect(bigAvatar).not.toBeNull()
  expect(bigAvatar?.querySelector('img')).toBeNull()
  expect(bigAvatar?.textContent).toContain('高')
})

it('组织架构两栏之间可拖动分隔条调宽：键盘微调、夹取范围并持久化', async () => {
  const { source } = organizationSource()
  render(<OrganizationPanel source={source} />)
  await screen.findByText('2 个')
  const divider = document.querySelector<HTMLDivElement>('div[role="separator"]')
  expect(divider).not.toBeNull()
  expect(divider?.getAttribute('aria-valuemin')).toBe('180')
  expect(divider?.getAttribute('aria-valuemax')).toBe('560')
  const columns = divider?.parentElement
  expect(columns?.style.gridTemplateColumns).toContain('260px')
  // 键盘右移 16px：260 -> 276，并写入 localStorage 持久化
  fireEvent.keyDown(divider as HTMLElement, { key: 'ArrowRight' })
  expect(columns?.style.gridTemplateColumns).toContain('276px')
  expect(window.localStorage.getItem('yuanshu-organization-tree-width')).toBe('276')
  // 连续左移到下限夹取 180
  for (let i = 0; i < 10; i++) fireEvent.keyDown(divider as HTMLElement, { key: 'ArrowLeft' })
  expect(columns?.style.gridTemplateColumns).toContain('180px')
  // 连续右移到上限夹取 560
  for (let i = 0; i < 30; i++) fireEvent.keyDown(divider as HTMLElement, { key: 'ArrowRight' })
  expect(columns?.style.gridTemplateColumns).toContain('560px')
  window.localStorage.clear()
})

it('指针拖动分隔条调宽：按容器左缘换算宽度并在松开后结束', async () => {
  const { source } = organizationSource()
  render(<OrganizationPanel source={source} />)
  await screen.findByText('2 个')
  const divider = document.querySelector<HTMLDivElement>('div[role="separator"]') as HTMLElement
  const columns = divider.parentElement as HTMLElement
  columns.getBoundingClientRect = () => ({
    left: 100, top: 0, width: 800, height: 600, right: 900, bottom: 600, x: 100, y: 0, toJSON: () => ({}),
  })
  divider.setPointerCapture = () => {}
  divider.releasePointerCapture = () => {}
  fireEvent.pointerDown(divider, { button: 0, pointerId: 1, clientX: 360 })
  fireEvent.pointerMove(divider, { pointerId: 1, clientX: 460 })
  expect(columns.style.gridTemplateColumns).toContain('360px')
  fireEvent.pointerUp(divider, { pointerId: 1 })
  expect(window.localStorage.getItem('yuanshu-organization-tree-width')).toBe('360')
  window.localStorage.clear()
})

it('双击父节点自动展开并保持选中，展开后再次双击不会收起', async () => {
  const { source } = organizationSource()
  render(<OrganizationPanel source={source} />)
  let company = await screen.findByRole('button', { name: /^少仕制造有限公司/u })
  expect(screen.queryByRole('button', { name: /^项目管理部/u })).toBeNull()
  fireEvent.doubleClick(company)
  expect(screen.getByRole('button', { name: /^项目管理部/u })).toBeTruthy()
  expect(screen.getByRole('button', { name: '收起 少仕制造有限公司' })).toBeTruthy()
  // 已展开状态下双击不收起
  company = screen.getByRole('button', { name: /^少仕制造有限公司/u })
  fireEvent.doubleClick(company)
  expect(screen.getByRole('button', { name: /^项目管理部/u })).toBeTruthy()
  expect(screen.getByRole('button', { name: /^项目管理部/u })).toBeTruthy()
})
