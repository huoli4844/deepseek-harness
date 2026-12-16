/** 组装用户原始右侧面板；脚本在无同源权限的 iframe 中运行，不接入业务写操作。 */
import { referenceStyle } from './referenceStyle.ts'
import { referenceMarkup } from './referenceMarkup.ts'
import { referenceScript } from './referenceScript.ts'
import { themeStyle, themeScript } from './theme-style.ts'
import { activityScript, activityStyle } from './activity.ts'
import { flowToggleScript, flowToggleStyle } from './flow.ts'
import { panelNavigationScript } from './navigation.ts'

/** 保留原有内容、三维画布及动画，禁止网络和父页面访问。 */
export const referenceDocument = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<style>${referenceStyle}${themeStyle}${activityStyle}${flowToggleStyle}</style></head><body>${referenceMarkup}<script>${themeScript}${referenceScript}${panelNavigationScript}${activityScript}${flowToggleScript}</script></body></html>`
