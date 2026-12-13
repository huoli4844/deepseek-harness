/** 工作记录独立容器；不创建工作台会话，不持有跨页面状态。 */
import { WeeklyDailyReportsScreen } from './WeeklyDailyReportsScreen.tsx'
import { workbenchChinese } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './panel.module.css'
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>(
  (value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))
/** 选择主面板后才挂载业务数据。 */
export function Panel() { return <div className={css.root}><WeeklyDailyReportsScreen t={t} /></div> }
