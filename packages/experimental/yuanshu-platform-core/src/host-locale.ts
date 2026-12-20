/** 读取 Host 设置中的 locale.preference，为元枢随包技能、工具与提示文案选择中文或英文。 */
import { existsSync } from 'node:fs'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-settings'

/** 元枢 Host 模型可见文案支持的语言；默认中文。 */
export type HostLanguage = 'zh' | 'en'

/**
 * 读取 Host 设置中的 locale.preference。
 * @param ctx - 插件上下文。
 * @returns 语言偏好原始值；设置服务未就绪或未选择语言时返回 undefined。
 */
export function readLocalePreference(ctx: Context): string | undefined {
  try {
    const descriptor = ctx.get('settings')?.describe({ redactSecrets: true }).find(item => item.ns === 'locale')
    const value: unknown = descriptor?.value
    if (typeof value !== 'object' || value === null || !('preference' in value)) return undefined
    return typeof value.preference === 'string' ? value.preference : undefined
  } catch (_error) {
    // 设置服务在启动早期或裁剪上下文中可能尚不可读，此时按中文处理。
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

/** 同一文案的中英文版本；中文保持原行为。 */
export interface LocalizedCopy {
  readonly zh: string
  readonly en: string
}

/** 随包技能可传纯字符串（仅中文）或中英文文案对象。 */
export type LocalizedText = string | LocalizedCopy

/**
 * 解析随包技能文案。
 * @param language - 当前 Host 语言。
 * @param value - 中英文文案对象或纯字符串。
 * @returns 当前语言对应的文案。
 */
export function resolveLocalized(language: HostLanguage, value: LocalizedText): string {
  return typeof value === 'string' ? value : localized(language, value.zh, value.en)
}

/**
 * 实时读取语言偏好并返回对应文案。
 * @param ctx - 插件上下文。
 * @param zh - 中文文案。
 * @param en - 英文文案。
 * @returns 当前语言对应的文案。
 */
export function localizedFor(ctx: Context, zh: string, en: string): string {
  return localized(hostLanguage(ctx), zh, en)
}

/**
 * 英文时优先返回同目录的 .en.md 文件；缺少英文版时回退原路径。
 * @param language - 当前 Host 语言。
 * @param path - 中文版 Markdown 路径。
 * @returns 实际读取的 Markdown 路径。
 */
export function localizedSkillPath(language: HostLanguage, path: string): string {
  if (language !== 'en' || path.endsWith('.en.md') || !path.endsWith('.md')) return path
  const english = `${path.slice(0, -3)}.en.md`
  return existsSync(english) ? english : path
}

/**
 * 批量选择技能及其配套文件的当前语言路径。
 * @param language - 当前 Host 语言。
 * @param paths - 中文版 Markdown 路径列表。
 * @returns 实际读取的 Markdown 路径列表。
 */
export function localizedSkillPaths(language: HostLanguage, paths: readonly string[]): string[] {
  return paths.map(path => localizedSkillPath(language, path))
}

/**
 * 从技能 Markdown 的 front matter 读取 description。
 * @param markdown - 技能 Markdown 文本。
 * @returns 声明的 description；缺失时返回 undefined。
 */
export function skillDescriptionOf(markdown: string): string | undefined {
  const closing = markdown.indexOf('---', 3)
  const head = closing === -1 ? markdown.slice(0, 2000) : markdown.slice(0, closing)
  return /^description:\s*(.+)\s*$/mu.exec(head)?.[1]?.trim()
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
  const disposeAll = (): void => {
    for (const dispose of disposers) dispose()
    disposers = []
  }
  scope.effect(() => disposeAll, 'yuanshu-platform-core: localized tools')
  scope.on('settings/document-updated', (ns) => {
    if (ns !== 'locale') return
    const next = hostLanguage(scope)
    if (next === language) return
    language = next
    disposeAll()
    disposers = register(language)
  })
}
