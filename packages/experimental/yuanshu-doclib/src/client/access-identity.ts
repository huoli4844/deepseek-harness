/** 访问令牌身份判定：区分静默刷新轮换出的后继令牌与人工切换账号后的新令牌。 */

/** 已发生的令牌轮换链：前一个访问令牌映射到刷新后的后继令牌。 */
const refreshedAccess = new Map<string, string>()

/**
 * 记录一次静默刷新产生的访问令牌后继关系。
 * @param previous - 刷新前使用的访问令牌。
 * @param current - 刷新后写入存储的访问令牌。
 */
export function recordRefreshedAccess(previous: string | null, current: string | null): void {
  if (!previous || !current || previous === current) return
  refreshedAccess.set(previous, current)
}

/**
 * 判断当前存储的访问令牌是否仍属于发起请求时的同一登录。
 * @param initial - 发起请求时读取的访问令牌。
 * @param current - 当前存储在 localStorage 中的访问令牌。
 * @returns 令牌相同，或当前令牌是该令牌经静默刷新链轮换得到时返回 true。
 */
export function sameRefreshedAccess(initial: string | null, current: string | null): boolean {
  if (!initial || !current) return false
  if (initial === current) return true
  let token = initial
  for (let index = 0; index < refreshedAccess.size; index++) {
    const next = refreshedAccess.get(token)
    if (!next) return false
    if (next === current) return true
    token = next
  }
  return false
}
