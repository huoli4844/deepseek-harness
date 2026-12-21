// @vitest-environment jsdom
/** 组织与编制数据源与展示回归：按目录隔离权限/失败状态，缺失数据不填假值。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { proxyIdentityRequest } from '../src/identity-proxy.ts'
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

it('岗位与职级视图按目录展示权限受限与失败提示，不把失败渲染成空目录', () => {
  const reload = vi.fn()
  render(<HrOrgCatalogView snapshot={{
    positions: { state: 'denied', data: undefined },
    jobGrades: { state: 'failure', data: undefined },
  }} loading={false} failed={false} reload={reload} onOpenLedger={() => {}} />)
  expect(screen.getByText('当前账号没有读取岗位目录的权限。')).toBeTruthy()
  expect(screen.getByText('职级目录读取失败。')).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  fireEvent.click(screen.getAllByRole('button', { name: '重试' })[0] as HTMLElement)
  expect(reload).toHaveBeenCalledTimes(1)
})

it('组织树在权限受限时显示专用提示，不渲染虚构部门', () => {
  render(<HrOrgTreeView organization={{ state: 'denied', data: undefined }} loading={false} failed={false}
    reload={() => {}} selectedDepartmentId={undefined} onSelectDepartment={() => {}} />)
  expect(screen.getByText('当前账号没有读取组织架构的权限。')).toBeTruthy()
  expect(screen.queryByRole('region', { name: '部门层级' })).toBeNull()
})

it('身份代理把职级目录路由转发到平台接口并保留租户头', async () => {
  const request = vi.fn<typeof fetch>(async () => Response.json({ data: [] }))
  vi.stubGlobal('fetch', request)
  const response = {
    writeHead: vi.fn(),
    end: vi.fn(),
  }
  await proxyIdentityRequest({ url: '/yuanshu-workbench/identity/job-grades', method: 'GET' },
    response, 'https://auth.test', 'https://data.test', 'Bearer token', '3', new AbortController().signal)
  const call = request.mock.calls[0]
  const target = call?.[0]
  const url = typeof target === 'string' ? target : target instanceof URL ? target.href : target?.url
  expect(url).toBe('https://auth.test/api/v1/job-grades/all')
  expect(call?.[1]).toMatchObject({ headers: { authorization: 'Bearer token', 'X-Active-Tenant': '3' } })
  expect(response.writeHead).toHaveBeenCalledWith(200, expect.objectContaining({ 'content-type': 'application/json; charset=utf-8' }))
})
