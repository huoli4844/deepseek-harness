/** 账号输入框候选联动：同名账号按租户区分，选择时提交真实用户名。 */
import { expect, it } from 'vitest'
import { loginAccountOptions, selectedLoginAccount } from '../src/api/account-options.ts'

it('当前租户优先，其他租户候选仍可直接选择并带出租户编码', () => {
  const options = loginAccountOptions({ lastTenant: 'a', accounts: [
    { tenantCode: 'b', account: 'admin' }, { tenantCode: 'a', account: 'admin' }, { tenantCode: 'a', account: 'staff' },
    { tenantCode: 'deleted', account: 'old' },
  ] }, [{ code: 'a', name: '企业甲' }, { code: 'b', name: '企业乙' }], 'a')
  expect(options.map(option => option.label)).toEqual(['admin（企业甲）', 'staff（企业甲）', 'admin（企业乙）'])
  const chosen = selectedLoginAccount(options, options[2]?.text ?? '')
  expect(chosen?.account).toBe('admin')
  expect(chosen?.tenantCode).toBe('b')
  expect(selectedLoginAccount(options, '新账号')).toBeUndefined()
})

it('平台账号单独显示，不与业务租户同名账号混淆', () => {
  const options = loginAccountOptions({ lastTenant: '', accounts: [
    { tenantCode: '', account: 'user' }, { tenantCode: 'a', account: 'user' },
  ] }, [{ code: 'a', name: '甲' }], '')
  expect(options[0]?.label).toBe('user（平台账号）')
  expect(options[0]?.text).not.toBe(options[1]?.text)
})
