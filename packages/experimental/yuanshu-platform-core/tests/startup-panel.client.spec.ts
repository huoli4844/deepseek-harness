/** 登录偏好必须与当前租户对应，过期偏好不改变当前租户入口。 */
import { expect, it } from 'vitest'
import { isHangyuTenant, prefersHangyuPanel } from '../src/client/app/startup-panel.ts'

it('航宇所选租户命中入口，切换租户后旧入口失效', () => {
  const storage = (tenant: string | null, landing: string | null) => ({ getItem: (key: string) => key === 'yuanshu-active-tenant' ? tenant : landing })
  expect(prefersHangyuPanel(storage('12', '12:yuanshu-hangyu'))).toBe(true)
  expect(prefersHangyuPanel(storage('8', '12:yuanshu-hangyu'))).toBe(false)
  expect(prefersHangyuPanel(storage('12', '12:yuanshu-workbench'))).toBe(false)
  expect(prefersHangyuPanel(storage('hangyu', 'hangyu:yuanshu-hangyu'))).toBe(false)
  expect(isHangyuTenant(storage('12', '12:yuanshu-hangyu'))).toBe(true)
  expect(isHangyuTenant(storage('8', '8:conversation'))).toBe(false)
  const values = (entries: Readonly<Record<string, string>>) => ({ getItem: (key: string) => entries[key] ?? null })
  expect(isHangyuTenant(values({ 'yuanshu-active-tenant': '5', 'yuanshu-active-tenant-code': 'hangyu' }))).toBe(true)
  expect(isHangyuTenant(values({ 'yuanshu-active-tenant': '5', 'yuanshu-active-tenant-name': '航宇智造' }))).toBe(true)
  expect(isHangyuTenant(values({ 'yuanshu-active-tenant': '3', 'yuanshu-active-tenant-code': 'shaoshi' }))).toBe(false)
})

it('租户运行时确认挂载航宇插件后启用租户标记', () => {
  const storage = {
    getItem: (key: string) => key === 'yuanshu-active-tenant' ? '12'
      : key === 'yuanshu-login-landing' ? '12:conversation'
        : key === 'yuanshu-tenant-hangyu' ? '12' : null,
  }
  expect(isHangyuTenant(storage)).toBe(true)
})
