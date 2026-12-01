/** 组织树成员归档规则：以成员部门 ID 映射直属节点；不依赖网络或界面。 */
import type { DepartmentNode, OrganizationMember } from './organization-model.ts'

/** 按直属部门分组，未知部门成员归入未分配区，保证可见成员不丢失。 */
export function groupOrganizationMembers(departments: readonly DepartmentNode[],
  members: readonly OrganizationMember[]): ReadonlyMap<number, readonly OrganizationMember[]> {
  const known = new Set<number>()
  const visit = (nodes: readonly DepartmentNode[]): void => {
    for (const node of nodes) { known.add(node.id); visit(node.children) }
  }
  visit(departments)
  const groups = new Map<number, OrganizationMember[]>()
  for (const member of members) {
    const id = known.has(member.departmentId) ? member.departmentId : 0
    const group = groups.get(id) ?? []
    group.push(member)
    groups.set(id, group)
  }
  for (const group of groups.values()) group.sort((a, b) =>
    (a.nickname || a.username).localeCompare(b.nickname || b.username, 'zh-CN'))
  return groups
}
