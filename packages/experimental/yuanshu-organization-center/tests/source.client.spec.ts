/** 组织架构插件数据层测试：同源路径、鉴权头、解析与独立降级，不访问真实网络。 */
import { describe, expect, it } from 'vitest'
import { createLiveOrganizationSource } from '../src/client/organization-source.ts'
import type { SourceFetch, SourceFetchInit, SourceFetchResponse } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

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

  it('成员目录按完整分页读取并解析人员属性字段', async () => {
    const { fetchImpl, calls } = fakeFetch(() => json({
      data: {
        list: [{
          id: 52, username: 'zhouwei', nickname: '周伟', department_id: 2, status: 1,
          effective_roles: [{ role_name: '项目经理' }], roles: [{ name: '旧角色' }],
          email: 'zhou@example.com', phone: '13800000000', tenant_username: 'sh_zhouwei',
          created_at: '2026-01-01T00:00:00Z', updated_at: '2026-06-01T00:00:00Z',
        }],
        page: 1,
        page_size: 200,
        total: 1,
      },
    }))
    const result = await createLiveOrganizationSource({ fetch: fetchImpl, storage: authStorage() })
      .loadDirectory(new AbortController().signal)
    const url = new URL(calls[0]?.url ?? '', 'http://localhost')
    expect(url.pathname).toBe('/yuanshu-workbench/organization/users')
    expect(url.searchParams.get('page')).toBe('1')
    expect(url.searchParams.get('page_size')).toBe('200')
    expect(url.searchParams.has('keyword')).toBe(false)
    expect(result.state).toBe('ready')
    if (result.state === 'ready') {
      expect(result.data[0]).toMatchObject({
        id: 52, nickname: '周伟', roles: ['项目经理'], departmentId: 2, status: 1,
        email: 'zhou@example.com', phone: '13800000000', tenantUsername: 'sh_zhouwei',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-06-01T00:00:00Z',
      })
    }
  })

  it('完整成员目录跨页读取，成员读取失败时整体降级不返回部分目录', async () => {
    const firstPage = Array.from({ length: 200 }, (_, index) => ({ id: index + 1, department_id: 2, status: 1 }))
    const { fetchImpl, calls } = fakeFetch((url) => {
      const page = Number(new URL(url, 'http://localhost').searchParams.get('page'))
      return json({ data: { list: page === 1 ? firstPage : [{ id: 999, department_id: 5 }], page, page_size: 200, total: 201 } })
    })
    const source = createLiveOrganizationSource({ fetch: fetchImpl, storage: authStorage() })
    const result = await source.loadDirectory(new AbortController().signal)
    expect(calls).toHaveLength(2)
    expect(result.state).toBe('ready')
    if (result.state === 'ready') {
      expect(result.data).toHaveLength(201)
      expect(result.data[200]?.id).toBe(999)
    }

    const failing = fakeFetch(url => json(url.includes('page=2') ? {} : { data: { list: firstPage, page: 1, page_size: 200, total: 201 } }))
    const failingSource = createLiveOrganizationSource({ fetch: failing.fetchImpl, storage: authStorage() })
    const failed = await failingSource.loadDirectory(new AbortController().signal)
    expect(failed).toEqual({ state: 'failure' })
  })

  it('未登录时不请求部门与成员目录并保持权限受限', async () => {
    const { fetchImpl, calls } = fakeFetch(() => json({ data: [] }))
    const source = createLiveOrganizationSource({ fetch: fetchImpl, storage: mutableStorage({}) })
    await expect(source.loadDepartments(new AbortController().signal)).resolves.toEqual({ state: 'denied' })
    await expect(source.loadDirectory(new AbortController().signal)).resolves.toEqual({ state: 'denied' })
    expect(calls).toHaveLength(0)
  })
})

describe('组织成员头像解析', () => {
  it('成员 avatar 只保留可用于图片展示的地址，非法值丢弃', async () => {
    const { fetchImpl } = fakeFetch(() => json({
      code: 0,
      data: { list: [
        { id: 61, username: 'a', nickname: '甲', avatar: 'https://img.example.cn/a.png', roles: [] },
        { id: 62, username: 'b', nickname: '乙', avatar: 'javascript:alert(1)', roles: [] },
        { id: 63, username: 'c', nickname: '丙', avatar: '', roles: [] },
        { id: 64, username: 'd', nickname: '丁', roles: [] },
      ], total: 4, page: 1, page_size: 10 },
    }))
    const source = createLiveOrganizationSource({ fetch: fetchImpl, storage: authStorage() })
    const result = await source.loadDirectory(new AbortController().signal)
    expect(result.state).toBe('ready')
    if (result.state === 'ready') {
      expect(result.data[0]?.avatar).toBe('https://img.example.cn/a.png')
      expect(result.data[1]?.avatar).toBeUndefined()
      expect(result.data[2]?.avatar).toBeUndefined()
      expect(result.data[3]?.avatar).toBeUndefined()
    }
  })
})
