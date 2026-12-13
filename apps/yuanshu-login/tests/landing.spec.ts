/** 入口只跟随已授权所选租户，不改变登录和权限。 */
import { expect, it } from 'vitest'
import { tenantLanding } from '../src/api/landing.ts'

it('航宇智造进入航宇，其余租户进入 Harness 对话', () => {
  expect(tenantLanding({ id: 12, name: '航宇智造' })).toBe('12:yuanshu-hangyu')
  expect(tenantLanding({ id: 8, name: '少仕科技' })).toBe('8:conversation')
  expect(() => tenantLanding({ id: 0, name: '航宇智造' })).toThrow('租户标识无效')
})
