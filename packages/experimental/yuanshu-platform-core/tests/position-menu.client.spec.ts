/** 岗位菜单配置：公共项恒定、业务项随原型与岗位画像变化。 */
import { describe, expect, it } from 'vitest'
import { roleIds } from '../src/client/core/fixtures.ts'
import { flattenEntries } from '../src/client/core/menu-model.ts'
import { landingForRole, menuForRole } from '../src/client/core/position-menus.ts'
import type { ViewId } from '../src/client/core/model.ts'

/** 取指定分组的菜单项标识，子项一并展开。 */
function idsInGroup(role: (typeof roleIds)[number], group: 'work' | 'business' | 'collaboration' | 'personal'): readonly ViewId[] {
  const section = menuForRole(role).find(item => item.id === group)
  if (section === undefined) throw new Error(`missing menu group ${group}`)
  return flattenEntries(section.entries).map(entry => entry.id)
}

describe('岗位菜单配置', () => {
  it('所有岗位都包含四个固定分组和全部公共项', () => {
    for (const role of roleIds) {
      expect(menuForRole(role).map(section => section.id)).toEqual(['work', 'business', 'collaboration', 'personal'])
      expect(idsInGroup(role, 'work')).toEqual(['dashboard', 'tasks', 'weekly-daily-reports', 'calendar'])
      expect(idsInGroup(role, 'collaboration')).toEqual(['organization', 'work-methods', 'groups'])
      expect(idsInGroup(role, 'personal')).toEqual(['profile'])
      expect([...idsInGroup(role, 'work'), ...idsInGroup(role, 'business')]).not.toContain('files')
    }
  })

  it('经营管理岗位不再显示经营重点和经营视角', () => {
    const management = idsInGroup('executive', 'business')
    expect(management).not.toContain('priorities')
    expect(management).not.toContain('operator-overview')
    expect(management).not.toContain('operator-decisions')
    expect(idsInGroup('procurement', 'business')).not.toContain('priorities')
    expect(idsInGroup('equipment', 'business')).not.toContain('operator-overview')
  })

  it('采购中心迁入 Harness 一级插件，采购岗菜单保留财务并隐藏无关模块', () => {
    const business = idsInGroup('procurement', 'business')
    expect(business[0]).toBe('finance-center')
    expect(business).not.toContain('procurement-center')
    expect(business).not.toContain('customer-resources')
    expect(business).not.toContain('project-operations')
    expect(business).not.toContain('work-hours')
  })

  it('人力中心加入业务菜单，人力岗位优先显示', () => {
    expect(idsInGroup('hr', 'business')[0]).toBe('human-center')
    expect(idsInGroup('executive', 'business')).toContain('human-center')
  })

  it('项目岗位保留业务中心，周报仍在我的工作', () => {
    const business = idsInGroup('project', 'business')
    expect(business).toEqual(expect.arrayContaining([
      'finance-center', 'quality-center',
    ]))
    expect(business).not.toContain('procurement-center')
    expect(business).not.toContain('weekly-daily-reports')
    expect(idsInGroup('project', 'work')).toContain('weekly-daily-reports')
  })

  it('执行岗位不再显示设备台账与工时，周报保留在公共分组', () => {
    for (const role of ['operator', 'equipment'] as const) {
      const business = idsInGroup(role, 'business')
      expect(business).not.toContain('equipment-ledger')
      expect(business).not.toContain('work-hours')
      expect(business).not.toContain('weekly-daily-reports')
      expect(idsInGroup(role, 'work')).toContain('weekly-daily-reports')
      expect(business).not.toContain('customer-resources')
      expect(business).not.toContain('contract-management')
    }
  })

  it('所有岗位移除旧业务入口，但保留页面路由的默认落地', () => {
    for (const role of roleIds) {
      const business = idsInGroup(role, 'business')
      for (const removed of ['priorities', 'operator-overview', 'project-operations', 'customer-resources', 'equipment-ledger', 'work-hours']) {
        expect(business).not.toContain(removed)
      }
    }
    expect(landingForRole('executive')).toBe('priorities')
    expect(landingForRole('project')).toBe('project-operations')
    expect(landingForRole('procurement')).toBe('dashboard')
  })
})
