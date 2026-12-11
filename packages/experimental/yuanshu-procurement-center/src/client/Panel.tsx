/** 独立采购面板：文案与页面组件由本插件维护，不依赖工作台页面模块。 */
import type { ProcurementT } from './modules/procurement-center/model.ts'
import { procurementZh } from './modules/procurement-center/procurement-locales.ts'
import { purchaseBoardZh } from './modules/procurement-center/dashboard-locales.ts'
import { ProcurementCenter } from './modules/procurement-center/ProcurementCenter.tsx'
import css from './panel.module.css'

const labels: Readonly<Record<string, string>> = { ...procurementZh, ...purchaseBoardZh }
const t: ProcurementT = (key, params) => {
  let value = labels[key] ?? key
  for (const [name, item] of Object.entries(params ?? {})) value = value.replaceAll(`{${name}}`, String(item))
  return value
}
/** 渲染采购综合看板。 */
export function Panel() { return <div className={css.root}><ProcurementCenter t={t} /></div> }
