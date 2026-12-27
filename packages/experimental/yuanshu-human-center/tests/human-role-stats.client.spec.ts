/** 人员角色统计聚合验证：跨页读取全部成员并按生效角色去重计数。 */
import { expect, it, vi } from 'vitest'

const listMembers = vi.hoisted(() => vi.fn())
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({
      fetchOrganizationMembers: listMembers,
    }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
import { fetchHumanRoleStats } from '../src/client/modules/human-center/role-stats-source.ts'

it('跨页汇总全公司成员角色、去重同人角色并保留成员统计', async () => {
  listMembers.mockImplementation(async (query: { readonly page: number }) => query.page === 1
    ? {
      list: [
        { id: 1, status: 1, roles: ['管理层', '研发工程', '管理层'], nickname: '张三', username: 'zhangsan', departmentId: 10 },
        { id: 2, status: 1, roles: ['研发工程'], nickname: undefined, username: 'lisi', departmentId: 11 },
        { id: 3, status: 0, roles: [] },
      ],
      page: 1, pageSize: 3, total: 4,
    }
    : {
      list: [{ id: 4, status: 1, roles: ['采购/供应链'], tenantUsername: 'wangwu', departmentId: 12 }],
      page: 2, pageSize: 3, total: 4,
    })
  const result = await fetchHumanRoleStats(new AbortController().signal)
  expect(listMembers).toHaveBeenCalledTimes(2)
  expect(listMembers.mock.calls[1]?.[0]).toMatchObject({ page: 2, pageSize: 200, keyword: '', departmentId: undefined })
  expect(result).toEqual({
    roles: [{ name: '研发工程', count: 2 }, { name: '采购/供应链', count: 1 }, { name: '管理层', count: 1 }],
    totalMembers: 4, assignedMembers: 3, activeMembers: 3,
    profiles: [
      { id: 1, name: '张三', roles: ['管理层', '研发工程'], departmentId: 10 },
      { id: 2, name: 'lisi', roles: ['研发工程'], departmentId: 11 },
      { id: 3, name: '员工 #3', roles: [], departmentId: undefined },
      { id: 4, name: 'wangwu', roles: ['采购/供应链'], departmentId: 12 },
    ],
  })
})

it('没有成员时返回空角色列表而不编造角色', async () => {
  listMembers.mockResolvedValue({ list: [], page: 1, pageSize: 200, total: 0 })
  await expect(fetchHumanRoleStats(new AbortController().signal)).resolves.toEqual({
    roles: [], totalMembers: 0, assignedMembers: 0, activeMembers: 0, profiles: [],
  })
})
