// @vitest-environment jsdom
/** 菜单岗位策略与测试开关回归；菜单可见不等于后台授权，不依赖接口。 */
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { visibleRoleMenus } from '../src/client/core/role-menu-visibility.ts'
import { useMenuPermissions } from '../src/client/app/use-menu-permissions.ts'
const business = (roles: readonly string[], positions: readonly string[] = [], enforce = true, live = true) =>
  visibleRoleMenus(enforce, roles, positions, live).find(section => section.id === 'business')?.entries.map(entry => entry.id) ?? []
afterEach(() => { cleanup(); localStorage.clear() })
it('采购岗位显示采购物资，人事质量财务按职责区分，多岗位取并集', () => {
  expect(business([], ['采购专员'])).toContain('procurement-center')
  expect(business([], ['采购专员'])).toContain('material-center')
  expect(business([], ['采购专员'])).not.toContain('human-center')
  expect(business(['人事专员'])).toContain('human-center')
  expect(business(['质量主管'])).toContain('quality-center')
  expect(business(['财务会计'])).toContain('finance-center')
  expect(business(['采购专员', '人事主管'])).toEqual(expect.arrayContaining(['procurement-center', 'human-center']))
})
it('管理角色显示全部，身份未加载不推断业务菜单，关闭开关显示全部', () => {
  expect(business(['shaoshi_admin'])).toEqual(expect.arrayContaining(['human-center', 'quality-center', 'finance-center']))
  expect(business(['shaoshi_admin'], [], true, false)).toEqual([])
  expect(business([], [], false, false)).toEqual(expect.arrayContaining(['human-center', 'procurement-center', 'material-center']))
  for (const id of ['priorities', 'operator-overview', 'project-operations', 'customer-resources', 'equipment-ledger', 'work-hours']) {
    expect(business([], [], false, false)).not.toContain(id)
  }
  expect(visibleRoleMenus(true, [], [], false).find(section => section.id === 'work')?.entries.length).toBeGreaterThan(0)
})
it('开关默认开启，仅显式关闭后持久化为全部菜单', () => {
  const first = renderHook(() => useMenuPermissions())
  expect(first.result.current.enforced).toBe(true)
  act(() => { first.result.current.update(false) })
  first.unmount()
  const next = renderHook(() => useMenuPermissions())
  expect(next.result.current.enforced).toBe(false)
  act(() => { next.result.current.update(true) })
  expect(next.result.current.enforced).toBe(true)
})
