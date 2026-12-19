/** 公共中心数据层测试：同源路径、鉴权头、解析、独立降级与身份切换丢弃旧数据，不访问真实网络。 */
import { describe, expect, it, vi } from 'vitest'
import { createLiveMyWorkSource } from '../src/client/my-work-source.ts'
import { createLiveOrganizationSource } from '../src/client/organization-source.ts'
import { createLiveProfileSource } from '../src/client/profile-source.ts'
import type { SourceFetch, SourceFetchInit, SourceFetchResponse } from '../src/client/source-shared.ts'

interface FakeCall {
  readonly url: string
  readonly method: string | undefined
  readonly headers: Readonly<Record<string, string>>
}

function json(body: unknown, status = 200): SourceFetchResponse {
  return { ok: status >= 200 && status < 300, status, json: async () => body }
}

function mutableStorage(values: Record<string, string>): Pick<Storage, 'getItem'> & { values: Record<string, string> } {
  return {
    values,
    getItem: key => values[key] ?? null,
  }
}

function authStorage() {
  return mutableStorage({ 'workbench-client-token': 'token-1', 'yuanshu-active-tenant': '100' })
}

function fakeFetch(handler: (url: string, init: SourceFetchInit) => SourceFetchResponse): { fetchImpl: SourceFetch; calls: FakeCall[] } {
  const calls: FakeCall[] = []
  const fetchImpl: SourceFetch = async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers })
    return handler(url, init)
  }
  return { fetchImpl, calls }
}

function myWorkResponses(): Record<string, SourceFetchResponse> {
  return {
    '/yuanshu-workbench/identity/profile': json({
      code: 200,
      data: {
        active_roles: [{ code: 'project_manager', name: '项目经理', data_scope: { scope_type: 'department', department: '项目管理部', focus_scope: { project_count: 2, project_codes: ['EP220501'] } } }],
        visible_capabilities: ['workbench', { name: '项目管理' }],
        workbench: { name: '项目管理工作台' },
        tenant: { name: '少仕' },
      },
    }),
    '/yuanshu-workbench/home?section=dashboard': json({ name: '项目管理工作台', rows: [{ title: '今日待办', detail: '3' }] }),
    '/yuanshu-workbench/home?section=assistant': json({
      name: '项目管理工作台',
      items: [{ kind: 'risk', id: 7, title: '交付延期风险', code: 'R-001' }, { kind: 'task', id: 8, title: '确认计划' }],
    }),
    '/yuanshu-workbench/home?section=calendar': json({ name: '项目管理工作台', rows: [{ title: 'M1 样机验证', detail: '2026-12-25' }] }),
  }
}

describe('我的工作数据层', () => {
  it('缺少登录令牌或租户时不发起请求并保持权限受限', async () => {
    const fetchImpl = vi.fn<SourceFetch>()
    const snapshot = await createLiveMyWorkSource({ fetch: fetchImpl, storage: mutableStorage({}) }).load(new AbortController().signal)
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(snapshot.profile.state).toBe('denied')
    expect(snapshot.items.state).toBe('denied')
    expect(snapshot.milestones.state).toBe('denied')
  })

  it('按同源路径携带鉴权头读取并解析真实字段', async () => {
    const responses = myWorkResponses()
    const { fetchImpl, calls } = fakeFetch(url => responses[url] ?? json({}, 404))
    const snapshot = await createLiveMyWorkSource({ fetch: fetchImpl, storage: authStorage() }).load(new AbortController().signal)
    expect(calls.map(call => call.url)).toEqual([
      '/yuanshu-workbench/identity/profile',
      '/yuanshu-workbench/home?section=dashboard',
      '/yuanshu-workbench/home?section=assistant',
      '/yuanshu-workbench/home?section=calendar',
    ])
    expect(calls.every(call => call.method === 'GET')).toBe(true)
    expect(calls[0]?.headers).toEqual({ authorization: 'Bearer token-1', 'X-Active-Tenant': '100' })
    expect(snapshot.profile.state === 'ready' && snapshot.profile.data.roles[0]?.projectCount).toBe(2)
    expect(snapshot.profile.state === 'ready' && snapshot.profile.data.capabilities).toEqual(['workbench', '项目管理'])
    expect(snapshot.briefing.state === 'ready' && snapshot.briefing.data.rows).toHaveLength(1)
    expect(snapshot.items.state === 'ready' && snapshot.items.data.items).toHaveLength(2)
    expect(snapshot.milestones.state === 'ready' && snapshot.milestones.data.rows[0]?.title).toBe('M1 样机验证')
  })

  it('单个来源 401、500 或非法响应只降级对应区域', async () => {
    const responses = myWorkResponses()
    const { fetchImpl } = fakeFetch((url) => {
      if (url === '/yuanshu-workbench/identity/profile') return json({}, 401)
      if (url === '/yuanshu-workbench/home?section=dashboard') return json({}, 500)
      if (url === '/yuanshu-workbench/home?section=assistant') return json({ items: 'bad' })
      return responses[url] ?? json({}, 404)
    })
    const snapshot = await createLiveMyWorkSource({ fetch: fetchImpl, storage: authStorage() }).load(new AbortController().signal)
    expect(snapshot.profile).toEqual({ state: 'denied' })
    expect(snapshot.briefing).toEqual({ state: 'failure' })
    expect(snapshot.items).toEqual({ state: 'failure' })
    expect(snapshot.milestones.state).toBe('ready')
  })

  it('请求期间切换账号或租户时丢弃旧身份数据，不返回旧快照', async () => {
    const responses = myWorkResponses()
    const storage = authStorage()
    const { fetchImpl } = fakeFetch((url) => {
      storage.values['workbench-client-token'] = 'token-2'
      return responses[url] ?? json({}, 404)
    })
    const snapshot = await createLiveMyWorkSource({ fetch: fetchImpl, storage }).load(new AbortController().signal)
    expect(snapshot.profile).toEqual({ state: 'denied' })
    expect(snapshot.briefing).toEqual({ state: 'denied' })
    expect(snapshot.items).toEqual({ state: 'denied' })
    expect(snapshot.milestones).toEqual({ state: 'denied' })
  })

  it('请求取消后向上传递取消信号，不伪装成业务失败', async () => {
    const controller = new AbortController()
    const fetchImpl: SourceFetch = async (_url, init) => {
      controller.abort()
      expect(init.signal.aborted).toBe(true)
      throw new DOMException('aborted', 'AbortError')
    }
    await expect(createLiveMyWorkSource({ fetch: fetchImpl, storage: authStorage() }).load(controller.signal)).rejects.toThrow()
  })
})

describe('组织架构数据层', () => {
  it('读取部门树并解析层级与负责人', async () => {
    const { fetchImpl, calls } = fakeFetch(() => json({
      code: 0,
      data: [{ id: 1, name: '少仕制造有限公司', parent_id: 0, leader: '张总', children: [{ id: 2, name: '项目管理部', parent_id: 1, leader: '陈经理', children: [] }] }],
    }))
    const source = createLiveOrganizationSource({ fetch: fetchImpl, storage: authStorage() })
    const result = await source.loadDepartments(new AbortController().signal)
    expect(calls[0]?.url).toBe('/yuanshu-workbench/organization/departments/tree')
    expect(calls[0]?.method).toBe('GET')
    expect(result.state).toBe('ready')
    if (result.state === 'ready') {
      expect(result.data[0]?.leader).toBe('张总')
      expect(result.data[0]?.children[0]?.name).toBe('项目管理部')
    }
  })

  it('成员列表按后台分页与关键词请求，并解析有效角色与状态', async () => {
    const { fetchImpl, calls } = fakeFetch(() => json({
      data: {
        list: [{ id: 52, username: 'zhouwei', nickname: '周伟', department_id: 2, status: 1, effective_roles: [{ role_name: '项目经理' }], roles: [{ name: '旧角色' }] }],
        page: 2,
        page_size: 10,
        total: 21,
      },
    }))
    const result = await createLiveOrganizationSource({ fetch: fetchImpl, storage: authStorage() })
      .loadMembers({ page: 2, pageSize: 10, keyword: '周 伟' }, new AbortController().signal)
    const url = new URL(calls[0]?.url ?? '', 'http://localhost')
    expect(url.pathname).toBe('/yuanshu-workbench/organization/users')
    expect(url.searchParams.get('page')).toBe('2')
    expect(url.searchParams.get('page_size')).toBe('10')
    expect(url.searchParams.get('keyword')).toBe('周 伟')
    expect(result.state).toBe('ready')
    if (result.state === 'ready') {
      expect(result.data.total).toBe(21)
      expect(result.data.list[0]?.roles).toEqual(['项目经理'])
    }
  })

  it('选定部门时按该部门及全部下级部门本地过滤成员并分页', async () => {
    const { fetchImpl, calls } = fakeFetch((url) => {
      if (url === '/yuanshu-workbench/organization/departments/tree') {
        return json({
          data: [{
            id: 1, name: '公司', parent_id: 0, children: [
              { id: 2, name: '项目管理部', parent_id: 1, children: [{ id: 4, name: '交付组', parent_id: 2, children: [] }] },
              { id: 3, name: '财务部', parent_id: 1, children: [] },
            ],
          }],
        })
      }
      return json({
        data: {
          list: [
            { id: 1, nickname: '甲', department_id: 2, status: 1, roles: [] },
            { id: 2, nickname: '乙', department_id: 4, status: 1, roles: [] },
            { id: 3, nickname: '丙', department_id: 3, status: 1, roles: [] },
          ],
          page: 1,
          page_size: 200,
          total: 3,
        },
      })
    })
    const source = createLiveOrganizationSource({ fetch: fetchImpl, storage: authStorage() })
    const result = await source.loadMembers({ page: 1, pageSize: 10, keyword: '', departmentId: 2 }, new AbortController().signal)
    expect(calls[0]?.url).toBe('/yuanshu-workbench/organization/departments/tree')
    expect(calls[1]?.url).toContain('page_size=200')
    expect(result.state).toBe('ready')
    if (result.state === 'ready') {
      expect(result.data.total).toBe(2)
      expect(result.data.list.map(item => item.nickname)).toEqual(['甲', '乙'])
    }
  })

  it('直属人数统计跨页累加，成员读取失败时整体降级不返回部分统计', async () => {
    const firstPage = Array.from({ length: 200 }, (_, index) => ({ id: index + 1, department_id: 2, status: 1 }))
    const { fetchImpl, calls } = fakeFetch((url) => {
      const page = Number(new URL(url, 'http://localhost').searchParams.get('page'))
      return json({ data: { list: page === 1 ? firstPage : [{ id: 999, department_id: 5 }], page, page_size: 200, total: 201 } })
    })
    const source = createLiveOrganizationSource({ fetch: fetchImpl, storage: authStorage() })
    const result = await source.loadMemberCounts(new AbortController().signal)
    expect(calls).toHaveLength(2)
    expect(result.state).toBe('ready')
    if (result.state === 'ready') {
      expect(result.data.get(2)).toBe(200)
      expect(result.data.get(5)).toBe(1)
    }

    const failing = fakeFetch(url => json(url.includes('page=2') ? {} : { data: { list: firstPage, page: 1, page_size: 200, total: 201 } }))
    const failingSource = createLiveOrganizationSource({ fetch: failing.fetchImpl, storage: authStorage() })
    const failed = await failingSource.loadMemberCounts(new AbortController().signal)
    expect(failed).toEqual({ state: 'failure' })
  })
})

describe('个人中心数据层', () => {
  function profileResponses(): Record<string, SourceFetchResponse> {
    return {
      '/yuanshu-workbench/identity/me': json({
        data: { id: 52, username: 'zhouwei', nickname: '周伟', roles: [{ id: 1, name: '项目经理', code: 'pm' }], email: 'zhou@example.com', created_at: '2026-01-01T00:00:00Z' },
      }),
      '/yuanshu-workbench/identity/profile': json({
        data: { department: { name: '项目管理部' }, position: '项目经理', employee_no: 'SH-0052', leader: '陈经理', tenant: { name: '少仕' }, workbench: { name: '项目管理工作台' } },
      }),
      '/yuanshu-workbench/identity/positions': json({ data: { list: [{ id: 27, name: '项目经理', description: '负责交付' }] } }),
      '/yuanshu-workbench/user-positions?user_id=52': json({
        data: [
          { id: 1, user_id: 52, position_id: 27, is_primary: true, status: 1, effective_from: '2026-01-01' },
          { id: 2, user_id: 53, position_id: 27, is_primary: true },
        ],
      }),
      '/yuanshu-workbench/employee-access': json({
        data: { userId: 52, tenantId: '100', roles: [{ id: 1, name: '项目经理', code: 'pm' }], permissions: ['project.read'] },
      }),
    }
  }

  it('读取身份、档案、岗位、本人任职与权限，权限使用 POST 且过滤他人任职', async () => {
    const responses = profileResponses()
    const { fetchImpl, calls } = fakeFetch(url => responses[url] ?? json({}, 404))
    const snapshot = await createLiveProfileSource({ fetch: fetchImpl, storage: authStorage() }).load(new AbortController().signal)
    const accessCall = calls.find(call => call.url === '/yuanshu-workbench/employee-access')
    expect(accessCall?.method).toBe('POST')
    expect(calls.find(call => call.url === '/yuanshu-workbench/user-positions?user_id=52')?.method).toBe('GET')
    expect(snapshot.me.state === 'ready' && snapshot.me.data.nickname).toBe('周伟')
    expect(snapshot.profile.state === 'ready' && snapshot.profile.data.department).toBe('项目管理部')
    expect(snapshot.profile.state === 'ready' && snapshot.profile.data.supervisor).toBe('陈经理')
    expect(snapshot.assignments.state === 'ready' && snapshot.assignments.data).toHaveLength(1)
    expect(snapshot.access.state === 'ready' && snapshot.access.data.permissions).toEqual(['project.read'])
  })

  it('当前用户受限时不请求任职记录，且单个来源失败只降级对应区域', async () => {
    const responses = profileResponses()
    const { fetchImpl, calls } = fakeFetch((url) => {
      if (url === '/yuanshu-workbench/identity/me') return json({}, 401)
      if (url === '/yuanshu-workbench/employee-access') return json({}, 403)
      if (url === '/yuanshu-workbench/identity/positions') return json({}, 500)
      return responses[url] ?? json({}, 404)
    })
    const snapshot = await createLiveProfileSource({ fetch: fetchImpl, storage: authStorage() }).load(new AbortController().signal)
    expect(calls.some(call => call.url.startsWith('/yuanshu-workbench/user-positions'))).toBe(false)
    expect(snapshot.me).toEqual({ state: 'denied' })
    expect(snapshot.assignments).toEqual({ state: 'denied' })
    expect(snapshot.access).toEqual({ state: 'denied' })
    expect(snapshot.positions).toEqual({ state: 'failure' })
    expect(snapshot.profile.state).toBe('ready')
  })

  it('权限请求期间切换身份时丢弃全部旧身份数据，不回显旧资料', async () => {
    const responses = profileResponses()
    const storage = authStorage()
    const { fetchImpl } = fakeFetch((url) => {
      if (url === '/yuanshu-workbench/employee-access') storage.values['yuanshu-active-tenant'] = '200'
      return responses[url] ?? json({}, 404)
    })
    const snapshot = await createLiveProfileSource({ fetch: fetchImpl, storage }).load(new AbortController().signal)
    expect(snapshot.me).toEqual({ state: 'denied' })
    expect(snapshot.profile).toEqual({ state: 'denied' })
    expect(snapshot.assignments).toEqual({ state: 'denied' })
    expect(snapshot.access).toEqual({ state: 'denied' })
  })

  it('权限响应结构异常时降级为读取失败而不是部分成功', async () => {
    const responses = profileResponses()
    const { fetchImpl } = fakeFetch((url) => {
      if (url === '/yuanshu-workbench/employee-access') return json({ data: { userId: 52, roles: 'bad', permissions: ['ok'] } })
      return responses[url] ?? json({}, 404)
    })
    const snapshot = await createLiveProfileSource({ fetch: fetchImpl, storage: authStorage() }).load(new AbortController().signal)
    expect(snapshot.access).toEqual({ state: 'failure' })
  })
})
