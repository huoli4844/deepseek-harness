/** 非 React 模块的文案回退：调用方注入宿主翻译，未注入时按中文默认字典输出。 */
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import { en, zh, type WorkbenchKey } from '../core/locales/locales.ts'

/** 工作台命名空间的翻译函数。 */
export type WorkbenchTranslate = PropsLocale<'yuanshu.workbench'>['t']

const placeholder = /\{(\w+)\}/g
const dictionary: Readonly<Record<string, string | undefined>> = zh
const dictionaries: Readonly<Record<string, Readonly<Record<string, string | undefined>> | undefined>> = { en, zh }

function fill(template: string, params?: Record<string, unknown>): string {
  if (params === undefined) return template
  return template.replace(placeholder, (match: string, name: string) => name in params ? String(params[name]) : match)
}

/** 默认中文翻译，供测试和未注入语言服务的模块回退。 */
export const defaultWorkbenchTranslate: WorkbenchTranslate = (key, params) => {
  return fill(dictionary[key] ?? key, params)
}

/**
 * 按活动语言 id 从工作台默认字典解析文案，供只拿到其他命名空间翻译函数的共享组件回退。
 * 非中文语言回退英文，与宿主语言回退链一致。
 * @param localeId - 宿主当前活动语言标识。
 * @param key - 工作台文案键。
 * @param params - 模板占位符参数。
 * @returns 解析后的文案。
 */
export function fallbackWorkbenchText(localeId: string, key: WorkbenchKey, params?: Record<string, unknown>): string {
  const dict = dictionaries[localeId] ?? en
  return fill(dict[key] ?? key, params)
}

/**
 * 解析调用方注入的翻译函数，缺省时回退中文。
 * @param t - 宿主语言服务绑定的翻译函数。
 * @returns 可直接调用的工作台翻译函数。
 */
export function resolveWorkbenchTranslate(t?: WorkbenchTranslate): WorkbenchTranslate {
  return t ?? defaultWorkbenchTranslate
}
