/** 登录账号记忆：按登录租户隔离，只存账号名，不保存密码、令牌或授权信息。 */

/** 同一登录租户下的一个已记住账号。 */
export interface RememberedAccount {
  readonly tenantCode: string
  readonly account: string
}

/** 最近使用的租户和账号顺序，平台登录使用空租户编码。 */
export interface AccountMemory {
  readonly lastTenant: string
  readonly accounts: readonly RememberedAccount[]
}

/** 新版账号记忆存储键，旧键仅用于单次兼容读取。 */
export const ACCOUNT_MEMORY_KEY = 'yuanshu-login-accounts-v2'
const legacyKey = 'yuanshu-login-account'
const empty: AccountMemory = { lastTenant: '', accounts: [] }

/** 对存储内容逐项校验，密码等多余字段不会被带入新版记录。 */
export function parseAccountMemory(value: unknown): AccountMemory {
  if (typeof value !== 'object' || value === null || !('accounts' in value) || !Array.isArray(value.accounts)) return empty
  const accounts: RememberedAccount[] = []
  const entries: readonly unknown[] = value.accounts
  for (const item of entries) {
    if (typeof item !== 'object' || item === null || !('tenantCode' in item) || !('account' in item)
      || typeof item.tenantCode !== 'string' || typeof item.account !== 'string' || !item.account.trim()) continue
    const tenantCode = item.tenantCode.trim(), account = item.account.trim()
    if (!accounts.some(entry => entry.tenantCode === tenantCode && entry.account === account)) accounts.push({ tenantCode, account })
  }
  return { lastTenant: 'lastTenant' in value && typeof value.lastTenant === 'string' ? value.lastTenant.trim() : '', accounts }
}

/** 已有账号按最近成功登录排序，未勾选时只移除当前租户的当前账号。 */
export function updateAccountMemory(memory: AccountMemory, tenantCode: string, account: string, remember: boolean): AccountMemory {
  const tenant = tenantCode.trim(), username = account.trim()
  const accounts = memory.accounts.filter(item => item.tenantCode !== tenant || item.account !== username)
  return { lastTenant: tenant, accounts: remember && username ? [{ tenantCode: tenant, account: username }, ...accounts] : accounts }
}

/** 仅查询所选租户的账号，禁止把其他租户的用户名自动带入。 */
export function accountsForTenant(memory: AccountMemory, tenantCode: string): readonly string[] {
  return memory.accounts.filter(item => item.tenantCode === tenantCode.trim()).map(item => item.account)
}

/** 旧版没有租户信息，兼容到平台登录组，不猜测旧账号所属企业。 */
export function readAccountMemory(storage: Pick<Storage, 'getItem'>): AccountMemory {
  try {
    const raw = storage.getItem(ACCOUNT_MEMORY_KEY)
    if (raw !== null) return parseAccountMemory(JSON.parse(raw))
    const old = storage.getItem(legacyKey)?.trim()
    return old ? { lastTenant: '', accounts: [{ tenantCode: '', account: old }] } : empty
  } catch { return empty }
}

/** 登录成功后保存，存储受限不阻断登录，也不清除其他租户账号。 */
export function saveAccountMemory(storage: Pick<Storage, 'setItem' | 'removeItem'>, memory: AccountMemory): boolean {
  try {
    storage.setItem(ACCOUNT_MEMORY_KEY, JSON.stringify(parseAccountMemory(memory)))
    storage.removeItem(legacyKey)
    return true
  } catch { return false }
}
