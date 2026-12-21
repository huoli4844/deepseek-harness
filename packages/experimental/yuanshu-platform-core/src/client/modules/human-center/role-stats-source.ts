/** 全公司人员角色统计：复用组织成员分页读取，汇总当前租户所有账号的生效角色分布。 */
import { fetchOrganizationMembers } from '../business-modules/organization-api.ts'

/** 单个角色的成员人数。 */
export interface HumanRoleCount {
  readonly name: string
  readonly count: number
}

/** 全公司人员角色统计快照。 */
export interface HumanRoleStats {
  readonly roles: readonly HumanRoleCount[]
  readonly totalMembers: number
  readonly assignedMembers: number
  readonly activeMembers: number
}

const PAGE_SIZE = 200
const PAGE_LIMIT = 100

/**
 * 读取全部组织成员并汇总生效角色分布；一人拥有多个角色时按角色分别计数。
 * @param signal - 请求取消信号。
 * @returns 按人数倒序排列的角色分布与成员统计。
 */
export async function fetchHumanRoleStats(signal: AbortSignal): Promise<HumanRoleStats> {
  const counts = new Map<string, number>()
  let totalMembers = 0
  let assignedMembers = 0
  let activeMembers = 0
  for (let page = 1; page <= PAGE_LIMIT; page += 1) {
    const result = await fetchOrganizationMembers({ departmentId: undefined, keyword: '', page, pageSize: PAGE_SIZE }, signal)
    for (const member of result.list) {
      totalMembers += 1
      if (member.status === 1) activeMembers += 1
      const names = [...new Set(member.roles.map(name => name.trim()).filter(name => name !== ''))]
      if (names.length > 0) assignedMembers += 1
      for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    if (result.list.length === 0 || page * result.pageSize >= result.total) break
    if (page === PAGE_LIMIT) throw new Error('Organization members exceed supported range')
  }
  const roles = [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((left, right) => right.count - left.count || left.name.localeCompare(right.name, 'zh-CN'))
  return { roles, totalMembers, assignedMembers, activeMembers }
}
