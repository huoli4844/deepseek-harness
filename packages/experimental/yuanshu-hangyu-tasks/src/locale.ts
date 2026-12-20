/** 航宇待办 Host 文案语言选择：读取 Host 设置 locale.preference，默认中文。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-settings'

/** 航宇待办 Host 文案支持的语言。 */
export type HostLanguage = 'zh' | 'en'

/**
 * 实时读取 Host 语言偏好。
 * @param ctx - 插件上下文。
 * @returns en* 偏好返回 en，其余或设置不可读时返回 zh。
 */
export function hostLanguage(ctx: Context): HostLanguage {
  try {
    const locale = ctx.get('settings')?.describe({ redactSecrets: true }).find(item => item.ns === 'locale')
    const value = locale?.value
    if (typeof value !== 'object' || value === null || !('preference' in value)) return 'zh'
    const preference = value.preference
    return typeof preference === 'string' && preference.trim().toLowerCase().startsWith('en') ? 'en' : 'zh'
  } catch (_error) {
    // 设置服务在启动早期可能尚不可读，此时按中文处理。
    return 'zh'
  }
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
 * 注册随语言变化的待办工具，语言偏好变化时重新注册以更新下一次请求的工具描述。
 * @param scope - 已注入 tools 的插件上下文。
 * @param register - 按语言注册工具并返回本次注册的注销函数。
 */
export function registerLocalizedTools(scope: Context, register: (language: HostLanguage) => () => void): void {
  let dispose: (() => void) | undefined
  const refresh = (): void => {
    dispose?.()
    dispose = register(hostLanguage(scope))
  }
  scope.effect(() => {
    refresh()
    return () => {
      dispose?.()
      dispose = undefined
    }
  }, 'yuanshu-hangyu-tasks: localized tools')
  scope.on('settings/document-updated', (ns) => {
    if (ns !== 'locale') return
    refresh()
  })
}
