// @vitest-environment jsdom
/** 组织与编制数据源与展示回归：按目录隔离权限/失败状态，缺失数据不填假值。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { updateOrganizationMemberDepartment } from '../src/client/modules/business-modules/organization-api.ts'
import { fetchHrOrgSnapshot } from '../src/client/modules/human-center/hr-org-source.ts'
import { HrOrgCatalogView } from '../src/client/modules/human-center/HrOrgCatalogView.tsx'
import { HrOrgTreeView } from '../src/client/modules/human-center/HrOrgTreeView.tsx'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.unstubAllGlobals()
})

function setupStorage(): void {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
}

const user = (n: number) => ({ id: n, username: `user${String(n)}`, nickname: `成员${String(n)}`, department_id: 1, status: 1, roles: [] })

it('并发读取组织树、岗位与职级目录并按返回字段解析', async () => {
  setupStorage()
  const request = vi.fn<typeof fetch>(async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-workbench/organization/departments/tree')) {
      return Response.json({ data: [{ id: 1, name: '技术中心', code: 'D-TECH', parent_id: 0, leader: '孙宇', status: 1, children: [] }] })
    }
    if (url.startsWith('/yuanshu-workbench/organization/users')) {
      return Response.json({ data: { list: [user(1)], page: 1, page_size: 200, total: 1 } })
    }
    if (url === '/yuanshu-workbench/identity/positions') {
      return Response.json({ data: { list: [{ id: 1, name: '研发工程师', code: 'P-RD', description: '负责研发', sequence: '1' }] } })
    }
    if (url === '/yuanshu-workbench/identity/job-grades') {
      return Response.json({ data: [{ id: 1, name: 'P5', code: 'G5', description: '骨干', rank_order: 1 }] })
    }
    return new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', request)
  const snapshot = await fetchHrOrgSnapshot(new AbortController().signal)
  expect(snapshot.organization.state).toBe('ready')
  expect(snapshot.organization.data?.departments[0]?.code).toBe('D-TECH')
  expect(snapshot.organization.data?.stats.active).toBe(1)
  expect(snapshot.positions.state).toBe('ready')
  expect(snapshot.positions.data?.[0]).toMatchObject({ name: '研发工程师', code: 'P-RD', description: '负责研发', sequence: '1' })
  expect(snapshot.jobGrades.state).toBe('ready')
  expect(snapshot.jobGrades.data?.[0]).toMatchObject({ name: 'P5', code: 'G5', description: '骨干', rankOrder: 1 })
})

it('单块目录权限不足或失败时只标记该块，其他目录继续可用', async () => {
  setupStorage()
  const request = vi.fn<typeof fetch>(async (input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-workbench/organization/departments/tree')) {
      return Response.json({ data: [{ id: 1, name: '技术中心', code: 'D-TECH', parent_id: 0, leader: '', status: 1, children: [] }] })
    }
    if (url.startsWith('/yuanshu-workbench/organization/users')) {
      return Response.json({ data: { list: [user(1)], page: 1, page_size: 200, total: 1 } })
    }
    if (url === '/yuanshu-workbench/identity/positions') return new Response(null, { status: 403 })
    if (url === '/yuanshu-workbench/identity/job-grades') return new Response(null, { status: 502 })
    return new Response(null, { status: 404 })
  })
  vi.stubGlobal('fetch', request)
  const snapshot = await fetchHrOrgSnapshot(new AbortController().signal)
  expect(snapshot.organization.state).toBe('ready')
  expect(snapshot.positions.state).toBe('denied')
  expect(snapshot.jobGrades.state).toBe('failure')
})

it('岗位视图按目录展示权限受限与读取失败提示，不把失败渲染成空目录', () => {
  const reload = vi.fn()
  const createPosition = vi.fn(async () => {})
  const updatePosition = vi.fn(async () => {})
  const { rerender } = render(<HrOrgCatalogView
    snapshot={{ positions: { state: 'denied', data: undefined } }}
    loading={false} failed={false} reload={reload} onOpenLedger={() => {}}
    onCreatePosition={createPosition} onUpdatePosition={updatePosition} />)
  expect(screen.getByText('当前账号没有读取岗位目录的权限。')).toBeTruthy()
  expect(screen.queryByRole('region', { name: '职级目录' })).toBeNull()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: '新建岗位' }).disabled).toBe(true)
  expect(screen.queryByRole('table')).toBeNull()
  rerender(<HrOrgCatalogView
    snapshot={{ positions: { state: 'failure', data: undefined } }}
    loading={false} failed={false} reload={reload} onOpenLedger={() => {}}
    onCreatePosition={createPosition} onUpdatePosition={updatePosition} />)
  expect(screen.getByRole('alert').textContent).toContain('岗位目录读取失败。')
  fireEvent.click(screen.getByRole('button', { name: '重试' }))
  expect(reload).toHaveBeenCalledTimes(1)
})

it('组织树在权限受限时显示专用提示，不渲染虚构部门', () => {
  render(<HrOrgTreeView organization={{ state: 'denied', data: undefined }} loading={false} failed={false}
    reload={() => {}} selectedDepartmentId={undefined} onSelectDepartment={() => {}} />)
  expect(screen.getByText('当前账号没有读取组织架构的权限。')).toBeTruthy()
  expect(screen.queryByRole('region', { name: '部门层级' })).toBeNull()
})

it('调整成员部门只提交 department_id 并拒绝非法部门标识', async () => {
  setupStorage()
  const request = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }))
  vi.stubGlobal('fetch', request)
  await updateOrganizationMemberDepartment(7, 2, new AbortController().signal)
  const [url, init] = request.mock.calls[0] ?? []
  expect(url).toBe('/yuanshu-workbench/organization/users/7')
  expect(init?.method).toBe('PUT')
  expect(init?.body).toBe('{"department_id":2}')
  await expect(updateOrganizationMemberDepartment(7, 0, new AbortController().signal))
    .rejects.toThrow('Invalid organization department move request')
})

const orgTree = {
  departments: [
    { id: 1, name: '技术中心', code: 'D-TECH', parentId: 0, leader: '孙宇', status: 1, totalMembers: 1, children: [] },
    { id: 2, name: '质量部', code: 'D-QA', parentId: 0, leader: '', status: 1, totalMembers: 0, children: [] },
  ],
  members: [
    { id: 77, username: 'u77', nickname: '未分配甲', avatarUrl: undefined, email: '', phone: '',
      tenantUsername: '', createdAt: '', updatedAt: '', departmentId: 0, status: 1, roles: [], roleIds: [] },
    { id: 78, username: 'u78', nickname: '技术成员', avatarUrl: undefined, email: '', phone: '',
      tenantUsername: '', createdAt: '', updatedAt: '', departmentId: 1, status: 1, roles: [], roleIds: [] },
  ],
  unassignedCount: 1,
  stats: { active: 2, inactive: 0, roles: [], monthly: [], tenure: [] },
}

it('组织树展示未分配部门成员，支持右键或按钮搜索并调整归属部门', async () => {
  const onMoveMember = vi.fn(async () => {})
  const selectDepartment = vi.fn()
  const organization = { state: 'ready' as const, data: orgTree }
  const { rerender } = render(<HrOrgTreeView organization={organization} loading={false} failed={false}
    reload={() => {}} selectedDepartmentId={undefined} onSelectDepartment={selectDepartment}
    onMoveMember={onMoveMember} />)
  const unassigned = screen.getByRole('button', { name: /未分配部门/u })
  expect(unassigned.textContent).toContain('1 人')
  fireEvent.click(unassigned)
  expect(selectDepartment).toHaveBeenCalledWith(0)
  rerender(<HrOrgTreeView organization={organization} loading={false} failed={false}
    reload={() => {}} selectedDepartmentId={0} onSelectDepartment={selectDepartment}
    onMoveMember={onMoveMember} />)
  expect(await screen.findByText('未分配甲')).toBeTruthy()
  const row = screen.getByText('未分配甲').closest('tr')
  expect(row).not.toBeNull()
  if (row !== null) fireEvent.contextMenu(row)
  const dialog = await screen.findByRole('dialog', { name: '调整「未分配甲」的部门' })
  fireEvent.change(within(dialog).getByRole('searchbox', { name: '搜索目标部门' }), { target: { value: '质量' } })
  await waitFor(() => { expect(within(dialog).queryByRole('button', { name: /技术中心/u })).toBeNull() })
  const option = within(dialog).getByRole('button', { name: /质量部/u })
  fireEvent.click(option)
  await waitFor(() => { expect(onMoveMember).toHaveBeenCalledWith(77, 2) })
  expect(await screen.findByText('已将「未分配甲」调整到「质量部」。')).toBeTruthy()
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
})

it('组织树支持把未分配成员拖放到目标部门', async () => {
  const onMoveMember = vi.fn(async () => {})
  render(<HrOrgTreeView organization={{ state: 'ready', data: orgTree }} loading={false} failed={false}
    reload={() => {}} selectedDepartmentId={0} onSelectDepartment={() => {}}
    onMoveMember={onMoveMember} />)
  expect(await screen.findByText('未分配甲')).toBeTruthy()
  const row = screen.getByText('未分配甲').closest('tr')
  const target = screen.getByRole('button', { name: /技术中心/u }).closest('div')
  expect(row).not.toBeNull()
  expect(target).not.toBeNull()
  if (row === null || target === null) return
  const store = new Map<string, string>()
  const dataTransfer = {
    effectAllowed: '', dropEffect: '',
    setData: (type: string, value: string) => { store.set(type, value) },
    getData: (type: string) => store.get(type) ?? '',
  }
  fireEvent.dragStart(row, { dataTransfer })
  fireEvent.dragOver(target, { dataTransfer })
  fireEvent.drop(target, { dataTransfer })
  await waitFor(() => { expect(onMoveMember).toHaveBeenCalledWith(77, 1) })
})
