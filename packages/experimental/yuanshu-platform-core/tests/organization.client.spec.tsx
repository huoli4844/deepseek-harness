// @vitest-environment jsdom
/** 组织架构页面：人员按部门归树，选中后展示画像和个人信息。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { zh } from '../src/client/core/locales/locales.ts'
import { OrganizationScreen } from '../src/client/modules/business-modules/OrganizationScreen.tsx'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })
const t = ((key: string) => zh[key as keyof typeof zh] ?? key) as never

function stubOrganizationFetch(writeStatus = 200): void {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.includes('/organization/departments/tree')) return Response.json({ data: { departments: [
      { id: 1, name: '总部', parent_id: 0, children: [
        { id: 2, name: '技术部', parent_id: 1, children: [] },
      ] },
    ] } })
    if (url.includes('/organization/roles')) return Response.json({ data: [
      { id: 51, name: '管理员', code: 'admin', status: 1 },
    ] })
    if (url.includes('/user-positions')) {
      const userId = Number(new URL(url, 'http://localhost').searchParams.get('user_id'))
      return Response.json({ data: { list: userId === 11 ? [
        { id: 91, user_id: 11, position_name: '技术主管', position_level: 'S04',
          position_category: '技术部', is_primary: true, status: 1 },
        { id: 92, user_id: 15, position_name: '其他人的岗位', status: 1 },
      ] : [], page: 1, page_size: 20, total: userId === 11 ? 2 : 0 } })
    }
    if (url.includes('/organization/users/')) {
      return writeStatus === 200 ? Response.json({ data: null })
        : new Response(JSON.stringify({ code: writeStatus }), { status: writeStatus })
    }
    if (url.includes('/organization/users')) {
      const page = Number(new URL(url, 'http://localhost').searchParams.get('page'))
      return Response.json({ data: { list: page === 1 ? [
        { id: 11, username: 'zhang.yi', nickname: '张一', tenant_username: 'zhang.tenant',
          created_at: '2026-01-01T00:00:00Z', updated_at: '2026-02-01T00:00:00Z',
          avatar: 'https://example.com/avatar-11.png', email: 'zhang@example.com', phone: '13800000000',
          department_id: 1, status: 1, effective_roles: [{ role_id: 51, role_name: '管理员' }] },
        { id: 15, username: 'wang.wu', nickname: '王五', department_id: 0, status: 1 },
        { id: 18, username: 'chen.san', nickname: '陈三', department_id: 2, status: 0 },
      ] : [], page, page_size: 200, total: 3 } })
    }
    throw new Error(`未预期的请求：${url} ${String(init?.method)}`)
  }))
}

it('将直属、子部门和未分配成员纳入树，点击后展示个人画像及资料', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  stubOrganizationFetch()
  render(<OrganizationScreen t={t} />)
  const tree = await screen.findByRole('tree', { name: '部门结构' })
  expect(within(tree).getByRole('button', { name: /张一/u }).textContent).toContain('管理员')
  const avatar = within(tree).getByRole('button', { name: /张一/u }).querySelector('img')
  expect(avatar?.getAttribute('src')).toBe('https://example.com/avatar-11.png')
  expect(within(tree).getByRole('button', { name: '王五' }).querySelector('img')).toBeNull()
  fireEvent.error(avatar!)
  expect(within(tree).getByRole('button', { name: /张一/u }).querySelector('img')).toBeNull()
  expect(within(tree).getByRole('button', { name: /张一/u }).textContent).toContain('张')
  expect(screen.getByRole('button', { name: '陈三' })).toBeDefined()
  expect(screen.getByRole('button', { name: '王五' })).toBeDefined()
  expect(screen.queryByRole('table', { name: '成员列表' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /张一/u }))
  const profile = screen.getByRole('region', { name: '人员画像与资料' })
  expect(within(profile).getByText('管理员')).toBeDefined()
  expect(within(profile).getByText('zhang@example.com')).toBeDefined()
  expect(within(profile).getByText('13800000000')).toBeDefined()
  expect(within(profile).getByText('zhang.tenant')).toBeDefined()
  expect(within(profile).getByText('2026年1月1日')).toBeDefined()
  expect(await within(profile).findByText('技术主管')).toBeDefined()
  expect(within(profile).getByText('主岗')).toBeDefined()
  expect(within(profile).queryByText('其他人的岗位')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '收起 总部' }))
  expect(screen.queryByRole('button', { name: /张一/u })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '展开 总部' }))
  expect(screen.getByRole('button', { name: /张一/u })).toBeDefined()
})

it('从个人信息面板编辑、删除时仍等待确认与后台成功回执', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  stubOrganizationFetch()
  render(<OrganizationScreen t={t} />)
  fireEvent.click(await screen.findByRole('button', { name: '王五' }))
  fireEvent.click(screen.getByRole('button', { name: '编辑成员' }))
  const edit = screen.getByRole('dialog', { name: '编辑成员' })
  await waitFor(() => { expect(within(edit).getByText('管理员')).toBeDefined() })
  const [, email] = within(edit).getAllByRole('textbox')
  fireEvent.change(email!, { target: { value: 'wang@example.com' } })
  fireEvent.click(within(edit).getByRole('button', { name: '保存' }))
  expect(await screen.findByText('成员信息已保存')).toBeDefined()
  const fetchMock = vi.mocked(fetch)
  expect(fetchMock.mock.calls.some(([url, init]) => typeof url === 'string'
    && url.endsWith('/organization/users/15') && init?.method === 'PUT')).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: '删除成员' }))
  const remove = screen.getByRole('dialog', { name: '删除成员' })
  expect(remove.textContent).toContain('删除后无法恢复')
  fireEvent.click(within(remove).getByRole('button', { name: '删除成员' }))
  expect(await screen.findByText('成员已删除')).toBeDefined()
  expect(fetchMock.mock.calls.some(([url, init]) => typeof url === 'string'
    && url.endsWith('/organization/users/15') && init?.method === 'DELETE')).toBe(true)
})

it('写操作失败时在确认弹窗内保留错误', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  stubOrganizationFetch(403)
  render(<OrganizationScreen t={t} />)
  fireEvent.click(await screen.findByRole('button', { name: /张一/u }))
  fireEvent.click(screen.getByRole('button', { name: '删除成员' }))
  const dialog = screen.getByRole('dialog', { name: '删除成员' })
  fireEvent.click(within(dialog).getByRole('button', { name: '删除成员' }))
  expect(await within(dialog).findByText('当前账号无权修改成员信息')).toBeDefined()
})
