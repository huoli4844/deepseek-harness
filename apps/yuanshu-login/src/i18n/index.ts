/** 登录页轻量国际化：读取登录服务注入的语言偏好，提供响应式翻译与文档语言同步。 */
import { ref, watch } from 'vue'
import { en } from './en'
import { resolveLoginLocale, type LoginLocale } from './resolve'
import { zh, type LoginMessageKey } from './zh'

export { resolveLoginLocale, type LoginLocale } from './resolve'
export type { LoginMessageKey } from './zh'

declare global {
  interface Window {
    /** 登录服务注入的 Host locale.preference；未选择语言时为 null。 */
    __YUANSHU_LOCALE_PREFERENCE__?: string | null
  }
}

/**
 * 把模板中的 {name} 占位符替换为实际值；缺失参数时保留占位符。
 * @param template - 含占位符的文案模板。
 * @param params - 占位符对应值。
 * @returns 替换后的文案。
 */
export function formatMessage(template: string, params?: Readonly<Record<string, string>>): string {
  if (params === undefined) return template
  return template.replaceAll(/\{([^{}]+)\}/gu, (placeholder, key: string) => params[key] ?? placeholder)
}

function readInjectedPreference(): unknown {
  return typeof window === 'undefined' ? undefined : window.__YUANSHU_LOCALE_PREFERENCE__
}

function readBrowserLanguages(): readonly string[] {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return []
  return [...navigator.languages, navigator.language]
}

/** 当前登录页语言；由 Host 设置偏好或浏览器语言初始化。 */
export const loginLocale = ref<LoginLocale>(resolveLoginLocale(readInjectedPreference(), readBrowserLanguages()))

/**
 * 切换登录页语言并同步页面标题与 lang 属性。
 * @param next - 目标语言。
 */
export function setLoginLocale(next: LoginLocale): void {
  loginLocale.value = next
}

/**
 * 在登录页切换语言并写回 Host 设置，与主应用语言设置保持同步。
 * @param next - 目标语言。
 * @returns 保存成功后完成；失败时恢复原语言并抛出错误。
 */
export async function changeLoginLocale(next: LoginLocale): Promise<void> {
  if (loginLocale.value === next) return
  const previous = loginLocale.value
  loginLocale.value = next
  try {
    const response = await fetch('/login-locale', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ preference: next }),
    })
    if (!response.ok) throw new Error(`login locale preference failed: HTTP ${String(response.status)}`)
    if (typeof window !== 'undefined') window.__YUANSHU_LOCALE_PREFERENCE__ = next
  } catch (error) {
    loginLocale.value = previous
    throw error
  }
}

/**
 * 翻译登录页文案；模板读取当前语言后会在语言切换时重新渲染。
 * @param key - 文案 key。
 * @param params - 可选的 {name} 占位符值。
 * @returns 当前语言下的文案。
 */
export function t(key: LoginMessageKey, params?: Readonly<Record<string, string>>): string {
  const dictionary = loginLocale.value === 'zh' ? zh : en
  return formatMessage(dictionary[key], params)
}

/** 同步文档语言与标题，使静态 index.html 的默认中文也能跟随界面语言。 */
export function applyDocumentLocale(): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = loginLocale.value === 'zh' ? 'zh-CN' : 'en'
  document.title = t('meta.title')
}

if (typeof document !== 'undefined') {
  applyDocumentLocale()
  watch(loginLocale, applyDocumentLocale)
}
