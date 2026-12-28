/** 个人中心插件数据层测试：同源路径、鉴权头、解析与独立降级，不访问真实网络。 */
import { describe, expect, it } from 'vitest'
import { createLiveProfileSource } from '../src/client/profile-source.ts'
import type { SourceFetch, SourceFetchInit, SourceFetchResponse } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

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

interface FakeCall {
  readonly url: string
  readonly method: string | undefined
  readonly headers: Readonly<Record<string, string>>
}

describe('个人中心数据层', () => {
  function profileResponses(): Record<string, SourceFetchResponse> {
    return {
      '/yuanshu-workbench/identity/me': json({
        data: { id: 52, username: 'zhouwei', nickname: '周伟', roles: [{ id: 1, name: '项目经理', code: 'pm' }], email: 'zhou@example.com', created_at: '2026-01-01T00:00:00Z' },
      }),
      '/yuanshu-workbench/identity/profile': json({
        data: { department: { name: '项目管理部' }, position: '项目经理', employee_no: 'SH-0052', leader: '陈经理', tenant: { name: '少仕' }, workbench: { name: '项目工作台' } },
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
