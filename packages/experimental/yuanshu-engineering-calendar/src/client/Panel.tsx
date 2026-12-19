/**
 * 工程日历主面板容器：编排「个人日历」与「工作台日程」两个视图切换。
 *
 * 不创建工作台会话、不持有跨页面状态；工作台日程数据源可注入以便测试。
 */
import { useCallback, useState } from 'react'
import { ManagementTabs, workbenchChinese } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PanelViewId, WorkbenchCalendarSource } from './model.ts'
import { ProjectCalendar } from './ProjectCalendar.tsx'
import { WorkbenchCalendar } from './WorkbenchCalendar.tsx'
import css from './panel.module.css'

const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>(
  (value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))

/** 面板顶部视图页签。 */
const TAB_ITEMS: readonly { readonly id: PanelViewId; readonly label: string }[] = [
  { id: 'personal', label: '个人日历' },
  { id: 'workbench', label: '工作台日程' },
]

/** 工程日历面板属性；工作台日程数据源可注入以便测试。 */
export interface PanelProps {
  readonly source?: WorkbenchCalendarSource | undefined
}

/**
 * 渲染工程日历面板。
 * @param props - 可选工作台日程数据源。
 * @returns 双视图面板元素。
 */
export function Panel({ source }: PanelProps = {}) {
  const [view, setView] = useState<PanelViewId>('personal')
  const changeView = useCallback((value: string) => {
    if (value === 'personal' || value === 'workbench') setView(value)
  }, [])
  return (
    <div className={css.root}>
      <div className={css.tabsRow}>
        <ManagementTabs label="日历视图" items={TAB_ITEMS} value={view} variant="segmented" onChange={changeView} />
      </div>
      <div className={css.content}>
        {view === 'personal'
          ? <ProjectCalendar t={t} />
          : <WorkbenchCalendar source={source} />}
      </div>
    </div>
  )
}
