/** 登录账号候选：按租户排序、区分同名账号，不保存密码或改变认证规则。 */
import type { AccountMemory } from './remembered-accounts'
import { t } from '../i18n'

/** 显示用候选与真实登录字段分开，避免把租户标注当作用户名提交。 */
export interface LoginAccountOption {
  readonly text: string
  readonly label: string
  readonly account: string
  readonly tenantCode: string
}

/** 当前租户的账号排在最前，其他已授权可选租户账号仍可直接选择。 */
export function loginAccountOptions(memory: AccountMemory, tenants: readonly { code: string; name: string }[],
  tenantCode: string): LoginAccountOption[] {
  return memory.accounts.filter(item => item.tenantCode === '' || tenants.some(tenant => tenant.code === item.tenantCode))
    .map((item) => {
      const tenant = item.tenantCode === '' ? t('accountOption.platform') : tenants.find(entry => entry.code === item.tenantCode)?.name ?? item.tenantCode
      const label = t('accountOption.label', { account: item.account, tenant })
      return { text: JSON.stringify([item.tenantCode, item.account]), label, account: item.account, tenantCode: item.tenantCode }
    }).sort((a, b) => Number(b.tenantCode === tenantCode) - Number(a.tenantCode === tenantCode))
}

/** 仅明确选择候选时联动租户，手工输入的用户名不猜测归属。 */
export function selectedLoginAccount(options: readonly LoginAccountOption[], value: string): LoginAccountOption | undefined {
  return options.find(option => option.text === value)
}
