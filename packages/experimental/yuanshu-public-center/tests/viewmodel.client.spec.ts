/** 公共中心视图模型纯函数测试：我的工作与个人中心的筛选、占位与任职生效判断。 */
import { describe, expect, it } from 'vitest'
import { buildMyWorkViewModel } from '../src/client/my-work-viewmodel.ts'
import { buildProfileViewModel } from '../src/client/profile-viewmodel.ts'
import {
  deniedMyWorkSnapshot,
  deniedProfileSnapshot,
  emptyMyWorkSnapshot,
  emptyProfileSnapshot,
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
