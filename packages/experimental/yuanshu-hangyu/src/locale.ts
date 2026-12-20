/** 读取 Host 设置中的 locale.preference，为航宇模型提示、工具与错误文案选择中文或英文。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-settings'

/** 航宇 Host 文案支持的语言；默认中文。 */
export type HostLanguage = 'zh' | 'en'

/**
 * 读取 Host 设置中的 locale.preference。
 * @param ctx - 插件上下文。
 * @returns 语言偏好字符串；设置服务未就绪或未选择语言时返回 undefined。
 */
export function readLocalePreference(ctx: Context): string | undefined {
  try {
    const descriptor = ctx.get('settings')?.describe({ redactSecrets: true }).find(item => item.ns === 'locale')
    const value: unknown = descriptor?.value
    if (typeof value !== 'object' || value === null || !('preference' in value)) return undefined
    return typeof value.preference === 'string' ? value.preference : undefined
  } catch (_error) {
    // 设置服务在启动早期可能尚不可读，此时按中文处理。
    return undefined
  }
}

/**
 * 判断语言偏好是否为英文。
 * @param preference - locale.preference 的原始值。
 * @returns en、en-US、en_GB 等英文偏好返回 true，其余返回 false。
 */
export function isEnglishPreference(preference: string | undefined): boolean {
  return preference !== undefined && /^en/iu.test(preference.trim())
}

/**
 * 每次调用实时读取 Host 语言偏好，使设置变更后的新请求立即使用新语言。
 * @param ctx - 插件上下文。
 * @returns 当前 Host 文案语言。
 */
export function hostLanguage(ctx: Context): HostLanguage {
  return isEnglishPreference(readLocalePreference(ctx)) ? 'en' : 'zh'
}

/**
 * 按语言选择中文或英文文案。
 * @param language - 当前 Host 语言。
 * @param zh - 中文文案。
 * @param en - 英文文案。
 * @returns 当前语言对应的文案。
 */
export function localized(language: HostLanguage, zh: string, en: string): string {
  return language === 'en' ? en : zh
}

/**
 * 注册随语言变化的工具，并在设置变更后重新注册，使下一次模型请求使用新语言的描述与参数说明。
 * @param scope - 已注入 tools 的插件上下文。
 * @param register - 按语言注册当前工具并返回注销函数。
 */
export function registerLocalizedTools(
  scope: Context,
  register: (language: HostLanguage) => readonly (() => void)[],
): void {
  let language = hostLanguage(scope)
  let disposers = register(language)
  scope.effect(() => () => {
    for (const dispose of disposers) dispose()
    disposers = []
  }, 'yuanshu-hangyu: localized tools')
  scope.on('settings/document-updated', (ns) => {
    if (ns !== 'locale') return
    const next = hostLanguage(scope)
    if (next === language) return
    language = next
    for (const dispose of disposers) dispose()
    disposers = register(language)
  })
}
