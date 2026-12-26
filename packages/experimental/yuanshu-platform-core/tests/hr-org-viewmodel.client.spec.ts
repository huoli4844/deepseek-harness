/** 组织与编制视图模型测试：验证启用人数、折叠可见性、总览占位与表格式样投影。 */
import { expect, it } from 'vitest'
import type { OrganizationTree } from '../src/client/modules/business-modules/organization-model.ts'
import {
  catalogSummary,
  membersOfDepartment,
  orgDepartmentRows,
  orgDepartmentTableRows,
  orgJobGradeTableRows,
  orgMemberTableRows,
  orgOverview,
  orgPartStatus,
  orgPositionTableRows,
  toggleOrgSort,
  visibleOrgRows,
} from '../src/client/modules/human-center/hr-org-viewmodel.ts'
import type { HrOrgSnapshot } from '../src/client/modules/human-center/hr-org-model.ts'

const member = (id: number, departmentId: number, status: number, nickname = '', roles: readonly string[] = []) => ({
  id, username: `user${String(id)}`, nickname, avatarUrl: undefined, email: '', phone: '',
  tenantUsername: '', createdAt: '2025-03-04 10:00:00', updatedAt: '', departmentId, status, roles, roleIds: [],
})

const tree: OrganizationTree = {
  departments: [
    {
      id: 1, name: '技术中心', code: 'D-TECH', parentId: 0, leader: '孙宇', status: 1, totalMembers: 0,
      children: [{
        id: 2, name: '研发一组', code: 'D-RD1', parentId: 1, leader: '罗建', status: 1, totalMembers: 0, children: [],
      }],
    },
    { id: 3, name: '产品部', code: 'D-PROD', parentId: 0, leader: '', status: 1, totalMembers: 0, children: [] },
  ],
  members: [
    member(1, 1, 1, '孙宇', ['管理层']),
    member(2, 1, 0, '停用账号'),
    member(3, 2, 1, ''),
    member(4, 2, 1, '李四'),
    member(5, 2, 0, '王五'),
    member(6, 0, 1, '未分配'),
  ],
  unassignedCount: 1,
  stats: { active: 4, inactive: 2, roles: [], monthly: [], tenure: [] },
}

it('部门行按先序计算直属与含下级启用人数，停用账号不计入', () => {
  const rows = orgDepartmentRows(tree)
  expect(rows.map(row => [row.id, row.depth, row.parentName, row.activeDirect, row.activeTotal, row.childCount]))
    .toEqual([
      [1, 0, '', 1, 3, 1],
      [2, 1, '技术中心', 2, 2, 0],
      [3, 0, '', 0, 0, 0],
    ])
  expect(rows[0]?.code).toBe('D-TECH')
})

it('折叠父部门只隐藏后代，展开全部后恢复完整行', () => {
  const rows = orgDepartmentRows(tree)
  expect(visibleOrgRows(rows, new Set([1])).map(row => row.id)).toEqual([1, 3])
  expect(visibleOrgRows(rows, new Set([2])).map(row => row.id)).toEqual([1, 2, 3])
  expect(visibleOrgRows(rows, new Set()).map(row => row.id)).toEqual([1, 2, 3])
})

it('直属成员只包含本部门并按启用状态与姓名排序，缺失昵称回退账号', () => {
  const rows = membersOfDepartment(tree, 2)
  expect(rows.map(row => [row.name, row.statusLabel, row.roles])).toEqual([
    ['李四', '启用账号', '未分配角色'],
    ['user3', '启用账号', '未分配角色'],
    ['王五', '停用账号', '未分配角色'],
  ])
  expect(rows.every(row => row.created === '2025-03-04')).toBe(true)
})

it('总览指标与关注项来自实际目录，失败目录使用占位与状态说明', () => {
  const ready: HrOrgSnapshot = {
    organization: { state: 'ready', data: tree },
    positions: { state: 'ready', data: [
      { id: '1', name: '研发工程师', code: 'P-RD', description: '负责研发', sequence: '1' },
      { id: '2', name: '测试工程师', code: 'P-QA', description: '', sequence: '2' },
    ] },
    jobGrades: { state: 'ready', data: [
      { id: '1', name: 'P5', code: 'G5', description: '骨干', rankOrder: 1 },
      { id: '2', name: 'P6', code: 'G6', description: '', rankOrder: 2 },
    ] },
  }
  const model = orgOverview(ready)
  expect(model.kpis.map(card => [card.label, card.value])).toEqual([
    ['部门数', '3'], ['启用成员', '4'], ['标准岗位', '2'], ['职级数', '2'],
  ])
  expect(model.topDepartments.map(row => row.name)).toEqual(['技术中心', '产品部'])
  expect(model.health.map(item => [item.id, item.value])).toEqual([
    ['depth', '2 层'], ['average', '1.0 人'], ['largest', '技术中心'], ['unassigned-ratio', '25.0%'],
  ])
  expect(model.focuses.map(item => [item.key, item.value])).toEqual([
    ['unassigned', '1 人'], ['inactive', '2 个'], ['position-description', '1 个'], ['grade-description', '1 个'],
  ])
  expect(model.partialUnavailable).toBe(false)

  const partial: HrOrgSnapshot = {
    organization: { state: 'denied', data: undefined },
    positions: { state: 'failure', data: undefined },
    jobGrades: { state: 'ready', data: [{ id: '1', name: 'P5', code: 'G5', description: '骨干', rankOrder: 1 }] },
  }
  const unavailable = orgOverview(partial)
  expect(unavailable.kpis.slice(0, 3).map(card => card.value)).toEqual(['— — —', '— — —', '— — —'])
  expect(unavailable.kpis[0]?.note).toBe('权限受限 · 来源：组织架构')
  expect(unavailable.kpis[2]?.note).toBe('读取失败 · 来源：岗位目录')
  expect(unavailable.departmentNotice).toBe('当前账号没有读取组织架构的权限。')
  expect(unavailable.health).toEqual([])
  expect(unavailable.focuses.map(item => item.key)).toEqual(['grade-description'])
  expect(unavailable.partialUnavailable).toBe(true)
  expect(orgPartStatus(true, false, undefined)).toBe('loading')
  expect(orgPartStatus(false, false, partial.organization)).toBe('denied')
  expect(orgPartStatus(false, true, partial.jobGrades)).toBe('failure')
  expect(orgPartStatus(false, false, partial.jobGrades)).toBe('ready')
})

it('排序切换与表格投影保留数值/空值语义', () => {
  expect(toggleOrgSort(undefined, 'name')).toEqual({ key: 'name', direction: 'asc' })
  expect(toggleOrgSort({ key: 'name', direction: 'asc' }, 'name')).toEqual({ key: 'name', direction: 'desc' })
  expect(toggleOrgSort({ key: 'name', direction: 'asc' }, 'leader')).toEqual({ key: 'leader', direction: 'asc' })
  const departments = orgDepartmentTableRows(orgDepartmentRows(tree), { key: 'activeTotal', direction: 'desc' })
  expect(departments.map(row => row.key)).toEqual([1, 2, 3])
  const members = orgMemberTableRows(membersOfDepartment(tree, 2), { key: 'name', direction: 'asc' })
  expect(members[0]?.cells.status).toEqual({ text: '启用账号', tone: 'success' })
  const positions = orgPositionTableRows([
    { id: '1', name: '研发工程师', code: 'P-RD', description: '负责研发', sequence: '1' },
    { id: '2', name: '测试工程师', code: 'P-QA', description: '', sequence: '2' },
  ], { key: 'sequence', direction: 'asc' })
  expect(positions.map(row => row.key)).toEqual(['1', '2'])
  const grades = orgJobGradeTableRows([
    { id: '1', name: 'P5', code: 'G5', description: '骨干', rankOrder: 1 },
    { id: '2', name: 'P6', code: 'G6', description: '', rankOrder: 2 },
  ], { key: 'rankOrder', direction: 'asc' })
  expect(grades.map(row => row.key)).toEqual(['1', '2'])
  expect(catalogSummary([{ description: '有' }, { description: ' ' }])).toEqual({ total: 2, described: 1, missing: 1 })
})
