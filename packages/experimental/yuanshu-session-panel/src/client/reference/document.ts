/** 组装用户原始右侧面板；脚本在无同源权限的 iframe 中运行，不接入业务写操作。 */
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'
import { referenceStyle } from './referenceStyle.ts'
import { referenceMarkupFor } from './referenceMarkup.ts'
import { referenceScriptFor } from './referenceScript.ts'
import { themeStyle, themeScript } from './theme-style.ts'
import { activityScriptFor, activityStyle } from './activity.ts'
import { flowToggleScriptFor, flowToggleStyle } from './flow.ts'
import { panelNavigationScriptFor } from './navigation.ts'

/**
 * 按当前语言组装隔离面板文档。
 * @param t - 文案翻译函数。
 * @param locale - 当前语言标识，用于文档 lang 属性。
 * @returns 完整 iframe 文档字符串。
 */
export function referenceDocumentFor(t: SessionPanelText, locale = 'zh'): string {
  const lang = locale === 'zh' ? 'zh-CN' : locale
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<style>${referenceStyle}${themeStyle}${activityStyle}${flowToggleStyle}</style></head><body>${referenceMarkupFor(t)}<script>${themeScript}${referenceScriptFor(t)}${panelNavigationScriptFor(t)}${activityScriptFor(t)}${flowToggleScriptFor(t)}</script></body></html>`
}

/** 默认中文隔离面板文档。 */
export const referenceDocument = referenceDocumentFor(defaultSessionPanelText)
