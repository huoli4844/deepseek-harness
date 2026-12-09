/** 入口只跟随已授权所选租户，不改变登录和权限。 */
import { expect, it } from 'vitest'
import { tenantLanding } from '../src/api/landing.ts'

it('航宇智造进入航宇，其余租户仍进入元枢工作台', () => {
  expect(tenantLanding({ id: 12, name: '航宇智造' })).toBe('12:yuanshu-hangyu')
  expect(tenantLanding({ id: 8, name: '少仕科技' })).toBe('8:yuanshu-workbench')
  expect(() => tenantLanding({ id: 0, name: '航宇智造' })).toThrow('租户标识无效')
})
