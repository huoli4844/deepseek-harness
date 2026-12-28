/** 组织架构视图模型纯函数测试：部门人员树、搜索过滤、选中详情与状态降级。 */
import { describe, expect, it } from 'vitest'
import { buildOrganizationViewModel } from '../src/client/organization-viewmodel.ts'
import { readyDepartments, readyDirectory } from './fixtures.client.ts'

describe('组织架构视图模型', () => {
  const readyBase = {
    departments: { state: 'ready' as const, data: readyDepartments() },
    directory: { state: 'ready' as const, data: readyDirectory() },
    selection: undefined,
    keyword: '',
  }

  it('部门树展示到人员节点，未匹配成员归入根节点并展示汇总', () => {
    const vm = buildOrganizationViewModel(readyBase)
    expect(vm.selected.kind).toBe('none')
    expect(vm.stats).toEqual({ departments: '2 个', members: '3 人', directMembers: '— — —', unassigned: '1 人' })
    expect(vm.tree.nodes.map(node => `${node.name}:${node.meta ?? ''}`)).toEqual([
      '少仕制造有限公司:2 人', '未匹配到部门:1 人',
    ])
    const company = vm.tree.nodes[0]
    expect(company?.children.map(node => node.name)).toEqual(['项目管理部'])
    expect(company?.children[0]?.children.map(node => node.name)).toEqual(['周伟', '高静'])
    expect(company?.children[0]?.children[0]?.meta).toBe('启用')
    expect(company?.children[0]?.children[1]?.meta).toBe('停用')
    const unassigned = vm.tree.nodes[1]
    expect(unassigned?.kind).toBe('unassigned')
    expect(unassigned?.children.map(node => node.name)).toEqual(['刘洋'])
  })

  it('选中部门展示负责人与人数口径，选中人员展示不同属性字段', () => {
    const department = buildOrganizationViewModel({ ...readyBase, selection: { kind: 'department', id: 2 } })
    expect(department.selected.kind).toBe('department')
    if (department.selected.kind !== 'department') throw new Error('应选中部门')
    expect(department.selected.department).toMatchObject({
      name: '项目管理部', parentName: '少仕制造有限公司',
    })
    expect(department.selected.department.leader.value).toBe('陈经理')
    expect(department.selected.department.directMembers.value).toBe('2 人')
    expect(department.selected.department.totalMembers.value).toBe('2 人')
    expect(department.stats.directMembers).toBe('2 人')
    expect(department.tree.selectedKey).toBe('department:2')

    const person = buildOrganizationViewModel({ ...readyBase, selection: { kind: 'member', id: 52 } })
    expect(person.selected.kind).toBe('person')
    if (person.selected.kind !== 'person') throw new Error('应选中人员')
    expect(person.selected.person).toMatchObject({
      name: '周伟', statusLabel: '启用', departmentName: '项目管理部',
    })
    const fields = new Map(person.selected.person.fields.map(item => [item.id, item.field.value]))
    expect(fields.get('username')).toBe('zhouwei')
    expect(fields.get('tenantUsername')).toBe('sh_zhouwei')
    expect(fields.get('department')).toBe('项目管理部')
    expect(fields.get('roles')).toBe('项目经理')
    expect(fields.get('email')).toBe('zhou@example.com')
    expect(fields.get('phone')).toBe('13800000000')
    expect(fields.get('createdAt')).toBe('2026年1月1日')

    const unassigned = buildOrganizationViewModel({ ...readyBase, selection: { kind: 'member', id: 54 } })
    expect(unassigned.selected.kind).toBe('person')
    if (unassigned.selected.kind === 'person') {
      expect(unassigned.selected.person.departmentName).toBe('未匹配到部门')
      expect(unassigned.selected.person.fields.find(item => item.id === 'department')?.field.value).toBe('未匹配到部门')
    }
    const group = buildOrganizationViewModel({ ...readyBase, selection: { kind: 'unassigned' } })
    expect(group.selected.kind).toBe('unassigned')
    if (group.selected.kind === 'unassigned') {
      expect(group.selected.group.memberCount.value).toBe('1 人')
      expect(group.selected.group.name).toBe('未匹配到部门')
    }
  })

  it('关键词快速搜索保留匹配节点路径，部门匹配展示完整子树并忽略大小写', () => {
    const person = buildOrganizationViewModel({ ...readyBase, keyword: 'ZHOUWEI' })
    expect(person.tree.keyword).toBe('ZHOUWEI')
    expect(person.tree.nodes[0]?.name).toBe('少仕制造有限公司')
    expect(person.tree.nodes[0]?.children.map(node => node.name)).toEqual(['项目管理部'])
    expect(person.tree.nodes[0]?.children[0]?.children.map(node => node.name)).toEqual(['周伟'])
    expect(person.tree.nodes[1]).toBeUndefined()

    const department = buildOrganizationViewModel({ ...readyBase, keyword: '项目管理' })
    expect(department.tree.nodes[0]?.children[0]?.children.map(node => node.name)).toEqual(['周伟', '高静'])

    const unassigned = buildOrganizationViewModel({ ...readyBase, keyword: '未匹配' })
    expect(unassigned.tree.nodes.map(node => node.name)).toEqual(['未匹配到部门'])
    expect(unassigned.tree.nodes[0]?.children.map(node => node.name)).toEqual(['刘洋'])

    const none = buildOrganizationViewModel({ ...readyBase, keyword: '不存在的人' })
    expect(none.tree.nodes).toHaveLength(0)
  })

  it('父部门人数包含本级直属与全部下级部门，缺失部门的成员也归入未匹配节点', () => {
    const departments = [{
      id: 1, name: '少仕科技总部', parentId: 0, children: [
        { id: 2, name: '职能中心', parentId: 1, children: [] },
        { id: 3, name: '审计审价组', parentId: 1, children: [] },
      ],
    }]
    const directory = [
      { id: 1, nickname: '甲', departmentId: 1, status: 1, roles: [] },
      { id: 2, nickname: '乙', departmentId: 2, status: 1, roles: [] },
      { id: 3, nickname: '丙', departmentId: 3, status: 1, roles: [] },
      { id: 4, nickname: '丁', departmentId: 99, status: 1, roles: [] },
      { id: 5, nickname: '戊', departmentId: undefined, status: 1, roles: [] },
    ]
    const vm = buildOrganizationViewModel({
      departments: { state: 'ready', data: departments },
      directory: { state: 'ready', data: directory },
      selection: { kind: 'department', id: 1 },
      keyword: '',
    })
    expect(vm.tree.nodes[0]?.meta).toBe('3 人')
    expect(vm.stats).toEqual({ departments: '3 个', members: '5 人', directMembers: '1 人', unassigned: '2 人' })
    const unassigned = vm.tree.nodes[1]
    expect(unassigned?.name).toBe('未匹配到部门')
    expect(unassigned?.children.map(node => node.name)).toEqual(['丁', '戊'])
    expect(vm.selected.kind).toBe('department')
  })

  it('加载中、受限、失败与空列表分别标记状态，目录失败不伪造人员与人数', () => {
    const loading = buildOrganizationViewModel({
      departments: { state: 'loading' },
      directory: { state: 'loading' },
      selection: undefined,
      keyword: '',
    })
    expect(loading.tree.state).toBe('loading')
    expect(loading.tree.directoryState).toBe('loading')
    expect(loading.tree.nodes).toHaveLength(0)
    expect(loading.stats).toEqual({
      departments: '— — —', members: '— — —', directMembers: '— — —', unassigned: '— — —',
    })

    const denied = buildOrganizationViewModel({
      departments: { state: 'denied' },
      directory: { state: 'denied' },
      selection: { kind: 'member', id: 52 },
      keyword: '',
    })
    expect(denied.tree.state).toBe('denied')
    expect(denied.selected.kind).toBe('none')

    const partial = buildOrganizationViewModel({
      departments: { state: 'ready', data: readyDepartments() },
      directory: { state: 'denied' },
      selection: { kind: 'department', id: 1 },
      keyword: '',
    })
    expect(partial.tree.state).toBe('ready')
    expect(partial.tree.directoryState).toBe('denied')
    expect(partial.tree.nodes[0]?.children).toHaveLength(1)
    expect(partial.tree.nodes[0]?.meta).toBeUndefined()
    expect(partial.stats).toMatchObject({ departments: '2 个', members: '— — —', unassigned: '— — —' })
    expect(partial.selected.kind).toBe('department')
    if (partial.selected.kind === 'department') {
      expect(partial.selected.countsState).toBe('denied')
      expect(partial.selected.department.directMembers.value).toBeUndefined()
    }

    const empty = buildOrganizationViewModel({
      departments: { state: 'ready', data: [] },
      directory: { state: 'ready', data: [] },
      selection: undefined,
      keyword: '',
    })
    expect(empty.tree.nodes).toHaveLength(0)
    expect(empty.tree.placeholder.source).toBe('组织部门树')
    expect(empty.selected.kind).toBe('none')
    expect(empty.stats).toEqual({ departments: '0 个', members: '0 人', directMembers: '— — —', unassigned: '0 人' })
  })
})
