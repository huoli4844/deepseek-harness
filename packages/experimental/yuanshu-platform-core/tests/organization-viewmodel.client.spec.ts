/** 组织成员分组保证未知部门成员仍在树中可见。 */
import { expect, it } from 'vitest'
import { groupOrganizationMembers } from '../src/client/modules/business-modules/organization-viewmodel.ts'

it('按直属部门归组，并将无效部门归入未分配区', () => {
  const node = { id: 1, name: '总部', parentId: 0, leader: '', status: 1, totalMembers: 0,
    children: [{ id: 2, name: '技术部', parentId: 1, leader: '', status: 1, totalMembers: 0, children: [] }] }
  const person = (id: number, departmentId: number) => ({ id, departmentId, username: `person${id}`, nickname: '',
    email: '', phone: '', avatarUrl: undefined, tenantUsername: '', createdAt: '', updatedAt: '', status: 1, roles: [], roleIds: [] })
  const groups = groupOrganizationMembers([node], [person(1, 1), person(2, 2), person(3, 999), person(4, 0)])
  expect(groups.get(1)?.map(item => item.id)).toEqual([1])
  expect(groups.get(2)?.map(item => item.id)).toEqual([2])
  expect(groups.get(0)?.map(item => item.id)).toEqual([3, 4])
})
