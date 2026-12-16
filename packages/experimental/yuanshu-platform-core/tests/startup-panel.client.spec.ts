/** 航宇租户标记必须与当前租户对应，过期标记不改变插件显隐判定。 */
import { expect, it } from 'vitest'
import { isHangyuTenant } from '../src/client/app/startup-panel.ts'

it('当前租户命中航宇标记，切换租户后旧标记失效', () => {
  const storage = (tenant: string | null, landing: string | null) => ({ getItem: (key: string) => key === 'yuanshu-active-tenant' ? tenant : landing })
  expect(isHangyuTenant(storage('12', '12:yuanshu-hangyu'))).toBe(true)
  expect(isHangyuTenant(storage('8', '12:yuanshu-hangyu'))).toBe(false)
  expect(isHangyuTenant(storage('12', '12:yuanshu-workbench'))).toBe(false)
  expect(isHangyuTenant(storage('hangyu', 'hangyu:yuanshu-hangyu'))).toBe(false)
  expect(isHangyuTenant(storage('8', '8:conversation'))).toBe(false)
})
