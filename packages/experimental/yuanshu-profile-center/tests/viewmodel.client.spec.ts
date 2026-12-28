/** 个人中心视图模型纯函数测试：资料、岗位、租户、权限与状态降级。 */
import { describe, expect, it } from 'vitest'
import { buildProfileViewModel } from '../src/client/profile-viewmodel.ts'
import { deniedProfileSnapshot, emptyProfileSnapshot, readyProfileSnapshot } from './fixtures.client.ts'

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
