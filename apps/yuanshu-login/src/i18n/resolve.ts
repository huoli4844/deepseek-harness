/** 登录页语言解析纯函数，不依赖 Vue 或浏览器全局。 */

/** 登录页支持的界面语言。 */
export type LoginLocale = 'zh' | 'en'

/** 把语言标签归一为登录页支持的 zh/en；无法识别时返回 undefined。 */
function matchLocale(value: unknown): LoginLocale | undefined {
  if (typeof value !== 'string') return undefined
  const primary = value.trim().toLowerCase().split(/[-_]/u)[0]
  if (primary === 'zh') return 'zh'
  if (primary === 'en') return 'en'
  return undefined
}

/**
 * 解析登录页界面语言：Host 设置偏好优先，其次按顺序匹配浏览器语言，均无法识别时保留中文。
 * @param preference - Host locale.preference，可能为空或无效。
 * @param languages - 浏览器或系统语言顺序。
 * @returns 登录页界面语言。
 */
export function resolveLoginLocale(preference: unknown, languages: readonly string[]): LoginLocale {
  const fromPreference = matchLocale(preference)
  if (fromPreference !== undefined) return fromPreference
  for (const language of languages) {
    const matched = matchLocale(language)
    if (matched !== undefined) return matched
  }
  return 'zh'
}
