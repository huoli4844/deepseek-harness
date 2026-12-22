/** 公共中心视图模型纯函数测试：筛选、占位、分页窗口与任职生效判断。 */
import { describe, expect, it } from 'vitest'
import { buildMyWorkViewModel } from '../src/client/my-work-viewmodel.ts'
import { buildOrganizationViewModel, paginationWindow } from '../src/client/organization-viewmodel.ts'
import { buildProfileViewModel } from '../src/client/profile-viewmodel.ts'
import {
  deniedMyWorkSnapshot,
  deniedProfileSnapshot,
  emptyMyWorkSnapshot,
  emptyProfileSnapshot,
  readyDepartments,
  readyMemberPage,
  readyMyWorkSnapshot,
  readyProfileSnapshot,
} from './fixtures.client.ts'

describe('我的工作视图模型', () => {
  it('展示岗位范围、简报摘要、里程碑与七个快捷入口，并说明跨工作台聚合边界', () => {
    const vm = buildMyWorkViewModel(readyMyWorkSnapshot())
    expect(vm.loadedAt).toContain('10:30')
    const role = vm.header.roles[0]
    expect(role?.name).toBe('项目经理')
    expect(role?.scope).toContain('范围类型 department')
    expect(role?.scope).toContain('2 个项目')
    expect(vm.header.workbench.value).toBe('项目工作台')
    expect(vm.briefing.cards.map(card => card.title)).toEqual(['今日待办', '风险事项'])
    expect(vm.briefing.cards[1]?.field.value).toBeUndefined()
    expect(vm.briefing.cards[1]?.field.source).toBe('岗位简报')
    expect(vm.milestones.rows[0]?.title).toBe('M1 样件验证')
    expect(vm.quickEntries.map(entry => entry.panelId)).toEqual([
      'yuanshu-procurement-center',
      'yuanshu-material-center',
      'yuanshu-quality-center',
      'yuanshu-finance-center',
      'yuanshu-human-center',
      'yuanshu-project-management',
      'yuanshu-executive-center',
    ])
    expect(vm.aggregationNote).toContain('跨工作台')
    expect(vm.aggregationNote).toContain('统一接口')
  })

  it('项目工作台名称兼容旧版后台返回的项目管理工作台文案', () => {
    const snapshot = readyMyWorkSnapshot()
    if (snapshot.profile.state !== 'ready') throw new Error('测试快照岗位来源应为就绪')
    const vm = buildMyWorkViewModel({
      ...snapshot,
      profile: {
        state: 'ready',
        data: { ...snapshot.profile.data, workbenchName: '项目管理工作台' },
      },
    })
    expect(vm.header.workbench.value).toBe('项目工作台')
  })

  it('风险任务支持按类型筛选并回退选中项，详情字段缺失保持占位', () => {
    const all = buildMyWorkViewModel(readyMyWorkSnapshot())
    expect(all.items.total).toBe(2)
    expect(all.items.riskCount).toBe(1)
    expect(all.items.taskCount).toBe(1)
    expect(all.items.selected?.id).toBe('risk-7')
    expect(all.items.list[1]?.fields.find(field => field.id === 'status')?.field.value).toBeUndefined()
    expect(all.items.list[1]?.fields.find(field => field.id === 'status')?.field.source).toBe('工作台风险与任务投影')

    const risks = buildMyWorkViewModel(readyMyWorkSnapshot(), { filter: 'risk' })
    expect(risks.items.filtered).toBe(1)
    expect(risks.items.list[0]?.kindLabel).toBe('风险')
    const tasks = buildMyWorkViewModel(readyMyWorkSnapshot(), { filter: 'task' })
    expect(tasks.items.list.map(item => item.id)).toEqual(['task-8'])
    expect(tasks.items.selected?.title).toBe('确认样件评审计划')
  })

  it('来源就绪但无数据时显示占位与来源，受限时各区域标记受限', () => {
    const empty = buildMyWorkViewModel(emptyMyWorkSnapshot())
    expect(empty.header.rolesPlaceholder.value).toBeUndefined()
    expect(empty.header.rolesPlaceholder.source).toBe('岗位档案')
    expect(empty.briefing.cards).toHaveLength(0)
    expect(empty.items.total).toBe(0)
    expect(empty.items.selected).toBeUndefined()
    expect(empty.milestones.rows).toHaveLength(0)

    const denied = buildMyWorkViewModel(deniedMyWorkSnapshot())
    expect(denied.header.state).toBe('denied')
    expect(denied.briefing.state).toBe('denied')
    expect(denied.items.state).toBe('denied')
    expect(denied.milestones.state).toBe('denied')
  })
})

describe('组织架构视图模型', () => {
  it('展开部门树、选中部门展示负责人与直属成员数', () => {
    const base = {
      departments: { state: 'ready' as const, data: readyDepartments() },
      counts: { state: 'ready' as const, data: new Map([[2, 1]]) },
      members: { state: 'ready' as const, data: readyMemberPage() },
      selectedDepartmentId: undefined,
      keyword: '',
    }
    const vm = buildOrganizationViewModel(base)
    expect(vm.departments.rows.map(row => `${row.name}:${row.depth}`)).toEqual(['少仕制造有限公司:0', '项目管理部:1'])
    expect(vm.departments.rows[0]?.totalCount).toBe('1 人')
    expect(vm.departments.rows[1]?.totalCount).toBe('1 人')
    expect(vm.departments.rows[0]).toMatchObject({ parentId: 0, hasChildren: true })
    expect(vm.departments.rows[1]).toMatchObject({ parentId: 1, hasChildren: false })
    expect(vm.selected.department?.name).toBe('少仕制造有限公司')
    expect(vm.selected.department?.leader.value).toBe('张总')
    expect(vm.selected.department?.directMembers.value).toBe('0 人')

    const selected = buildOrganizationViewModel({ ...base, selectedDepartmentId: 2 })
    expect(selected.selected.department?.name).toBe('项目管理部')
    expect(selected.selected.department?.parentName).toBe('少仕制造有限公司')
    expect(selected.selected.department?.leader.value).toBe('陈经理')
    expect(selected.selected.department?.directMembers.value).toBe('1 人')
    expect(selected.members.rows[0]).toMatchObject({
      displayName: '周伟',
      username: 'zhouwei',
      departmentName: '项目管理部',
      rolesLabel: '项目经理',
      statusLabel: '启用',
    })
    expect(selected.members.rows[1]?.statusLabel).toBe('停用')
    expect(selected.members.rows[1]?.rolesLabel).toBe('— — —')
    expect(selected.members.pageCount).toBe(3)
  })

  it('父部门人数包含本级直属与全部下级部门，选中部门仍保留直属人数口径', () => {
    const departments = [{
      id: 1, name: '少仕科技总部', parentId: 0, children: [
        { id: 2, name: '职能中心', parentId: 1, children: [] },
        { id: 3, name: '审计审价组', parentId: 1, children: [] },
      ],
    }]
    const vm = buildOrganizationViewModel({
      departments: { state: 'ready', data: departments },
      counts: { state: 'ready', data: new Map([[1, 2], [2, 0], [3, 1]]) },
      members: { state: 'ready', data: readyMemberPage() },
      selectedDepartmentId: 1,
      keyword: '',
    })
    expect(vm.departments.rows.map(row => `${row.name}:${row.totalCount}`)).toEqual([
      '少仕科技总部:3 人', '职能中心:0 人', '审计审价组:1 人',
    ])
    expect(vm.selected.department?.directMembers.value).toBe('2 人')
  })

  it('分页窗口每次最多 10 个页码并按每 10 页分组', () => {
    expect(paginationWindow(1, 25)).toEqual({ page: 1, pages: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] })
    expect(paginationWindow(10, 25)).toEqual({ page: 10, pages: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] })
    expect(paginationWindow(11, 25)).toEqual({ page: 11, pages: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20] })
    expect(paginationWindow(25, 25)).toEqual({ page: 25, pages: [21, 22, 23, 24, 25] })
    expect(paginationWindow(0, 1)).toEqual({ page: 1, pages: [1] })
  })

  it('加载中、受限、失败与空列表分别标记状态，成员与展示不回填假值', () => {
    const loading = buildOrganizationViewModel({
      departments: { state: 'loading' },
      counts: { state: 'loading' },
      members: { state: 'loading' },
      selectedDepartmentId: undefined,
      keyword: '',
    })
    expect(loading.departments.state).toBe('loading')
    expect(loading.members.state).toBe('loading')
    expect(loading.departments.rows).toHaveLength(0)

    const denied = buildOrganizationViewModel({
      departments: { state: 'denied' },
      counts: { state: 'denied' },
      members: { state: 'denied' },
      selectedDepartmentId: undefined,
      keyword: '周',
    })
    expect(denied.departments.state).toBe('denied')
    expect(denied.selected.department).toBeUndefined()
    expect(denied.members.state).toBe('denied')
    expect(denied.members.keyword).toBe('周')

    const empty = buildOrganizationViewModel({
      departments: { state: 'ready', data: [] },
      counts: { state: 'ready', data: new Map() },
      members: { state: 'ready', data: { list: [], page: 1, pageSize: 10, total: 0 } },
      selectedDepartmentId: undefined,
      keyword: '',
    })
    expect(empty.selected.department).toBeUndefined()
    expect(empty.members.total).toBe(0)
    expect(empty.members.pages).toEqual([1])
    expect(empty.departments.placeholder.source).toBe('组织部门树')
  })
})

describe('个人中心视图模型', () => {
  const NOW = Date.UTC(2026, 11, 19, 4, 0, 0)

  it('展示基础资料、来源、当前与兼任岗位、租户与权限概览', () => {
    const vm = buildProfileViewModel(readyProfileSnapshot(), { now: NOW })
    expect(vm.loadedAt).toContain('10:30')
    expect(vm.basic.state).toBe('ready')
    const field = (id: string) => vm.basic.fields.find(item => item.id === id)
    expect(field('name')?.field.value).toBe('周伟')
    expect(field('name')?.field.source).toBe('身份基础资料')
    expect(field('department')?.field.value).toBe('项目管理部')
    expect(field('department')?.field.source).toBe('工作台档案')
    expect(field('accountCreated')?.field.value).toBe('2026年1月1日')
    expect(vm.positions.state).toBe('ready')
    expect(vm.positions.primary.map(item => item.id)).toEqual(['assignment-1'])
    expect(vm.positions.concurrent.map(item => item.id)).toEqual(['assignment-2'])
    expect(vm.positions.primary[0]?.name.value).toBe('项目经理')
    expect(vm.positions.primary[0]?.rows.find(row => row.id === 'description')?.field.value).toBe('负责项目交付与风险跟踪')
    expect(vm.tenant.tenantName.value).toBe('少仕')
    expect(vm.tenant.tenantId.value).toBe('100')
    expect(vm.tenant.note).toContain('Harness 原生账号菜单')
    expect(vm.access.state).toBe('ready')
    expect(vm.access.roles.value).toBe('项目经理')
    expect(vm.access.permissions).toEqual(['procurement.read', 'project.read'])
    expect(vm.access.permissionCount.value).toBe('2 项')
  })

  it('缺失字段显示占位并保留来源，权限清单未返回时给出说明', () => {
    const vm = buildProfileViewModel(emptyProfileSnapshot(), { now: NOW })
    expect(vm.basic.state).toBe('ready')
    expect(vm.basic.fields.find(item => item.id === 'id')?.field.value).toBe('52')
    expect(vm.basic.fields.filter(item => item.id !== 'id').every(item => item.field.value === undefined)).toBe(true)
    expect(vm.basic.fields.every(item => item.field.source !== '')).toBe(true)
    expect(vm.positions.primary).toHaveLength(0)
    expect(vm.positions.concurrent).toHaveLength(0)
    expect(vm.positions.placeholder.value).toBeUndefined()
    expect(vm.tenant.tenantName.value).toBeUndefined()
    expect(vm.tenant.tenantId.value).toBeUndefined()
    expect(vm.access.roles.value).toBeUndefined()
    expect(vm.access.permissions).toBeUndefined()
    expect(vm.access.permissionNote).toContain('未返回权限清单')
  })

  it('单来源受限时保留其他来源并在对应区块标注受限', () => {
    const snapshot = readyProfileSnapshot()
    const denied = buildProfileViewModel(deniedProfileSnapshot(), { now: NOW })
    expect(denied.basic.state).toBe('denied')
    expect(denied.positions.state).toBe('denied')
    expect(denied.tenant.state).toBe('denied')
    expect(denied.access.state).toBe('denied')

    const partial = buildProfileViewModel({
      ...snapshot,
      profile: { state: 'failure' },
      access: { state: 'denied' },
    }, { now: NOW })
    expect(partial.basic.state).toBe('ready')
    expect(partial.basic.notices.map(notice => notice.what)).toEqual(['工作台档案'])
    expect(partial.basic.fields.find(item => item.id === 'department')?.field.value).toBeUndefined()
    expect(partial.tenant.state).toBe('failure')
    expect(partial.tenant.tenantName.value).toBeUndefined()
    expect(partial.tenant.tenantId.value).toBeUndefined()
    expect(partial.tenant.notices.map(notice => notice.state)).toEqual(['failure', 'denied'])
  })
})
