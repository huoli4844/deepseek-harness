/** 航宇客户端文案汇总：聚合各业务域中英词典，并提供纯函数翻译供视图模型与模拟数据复用。 */
import { assistantEn, assistantZh } from './assistant-locales.ts'
import { monitorDemoEn, monitorDemoZh } from './monitor-demo-locales.ts'
import { monitorEn, monitorZh } from './monitor-locales.ts'
import { shellEn, shellZh } from './shell-locales.ts'

/** 航宇命名空间英文词典，键集合是全部文案 key 的权威来源。 */
export const en = {
  ...shellEn,
  ...monitorEn,
  ...monitorDemoEn,
  ...assistantEn,
}

/** 航宇命名空间中文词典；类型约束保证与英文词典键集合完全一致。 */
export const zh: Record<keyof typeof en, string> = {
  ...shellZh,
  ...monitorZh,
  ...monitorDemoZh,
  ...assistantZh,
}

/** 航宇客户端文案 key。 */
export type HangyuLocaleKey = keyof typeof en

/** 航宇客户端翻译函数签名。 */
export type HangyuText = (key: HangyuLocaleKey, params?: Record<string, unknown>) => string

/**
 * 按语言 id 选择词典并替换模板占位符。
 * @param locale - 宿主活动语言 id；中文语言回退到 zh，其余语言回退到 en。
 * @param key - 文案 key 或未命中时的原样返回文本。
 * @param params - 模板参数。
 * @returns 翻译后的文本。
 */
export function hangyuTranslate(locale: string, key: string, params?: Record<string, unknown>): string {
  const dictionary: Readonly<Record<string, string>> = locale.toLowerCase().startsWith('zh') ? zh : en
  const template = dictionary[key] ?? key
  if (params === undefined) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match)
}

/** 默认中文翻译函数，供纯函数默认参数与无宿主场景使用。 */
export const defaultHangyuText: HangyuText = (key, params) => hangyuTranslate('zh', key, params)
