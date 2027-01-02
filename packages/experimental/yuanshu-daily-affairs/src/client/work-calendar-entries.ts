/** 工作日历条目投影：把个人日程与工作台截止事项映射为按日期展示的日历条目。 */
import type { CalendarItem } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MyWorkViewModel } from './my-work-viewmodel.ts'

/** 工作日历单条展示项。 */
export interface CalendarEntry {
  readonly key: string
  readonly date: string
  readonly time: string
  readonly title: string
  readonly kindLabel: string
  readonly tone: 'event' | 'danger' | 'warn' | 'accent'
  readonly detail: string | undefined
  readonly personal: CalendarItem | undefined
  /** 插件待办所属主面板；存在时点击条目可跳转办理。 */
  readonly panelId?: string | undefined
}

/**
 * 把个人日程与工作台截止事项投影为日历条目。
 * @param model - 我的工作视图模型。
 * @param personal - 个人日程列表。
 * @param showWorkbench - 是否包含经营工作台的风险、任务与里程碑截止事项。
 * @returns 按展示来源拼接的日历条目列表。
 */
export function buildCalendarEntries(
  model: MyWorkViewModel,
  personal: readonly CalendarItem[],
  showWorkbench: boolean,
): readonly CalendarEntry[] {
  const entries: CalendarEntry[] = personal.map(item => ({
    key: `personal-${item.id}`, date: item.date, time: item.time ?? '全天',
    title: item.title, kindLabel: '日程', tone: 'event', detail: item.event.location || item.event.description || undefined,
    personal: item,
  }))
  if (!showWorkbench) return entries
  for (const item of model.items.list) {
    if (item.deadline === undefined) continue
    entries.push({
      key: `work-${item.id}`, date: item.deadline, time: '截止', title: item.title,
      kindLabel: item.kindLabel, tone: item.kind === 'risk' ? 'danger' : 'warn',
      detail: item.meta === '' ? undefined : item.meta, personal: undefined,
    })
  }
  for (const row of model.milestones.rows) {
    if (row.date === undefined) continue
    entries.push({
      key: `milestone-${row.id}`, date: row.date, time: '计划', title: row.title,
      kindLabel: '里程碑', tone: 'accent', detail: row.detail === '' ? undefined : row.detail, personal: undefined,
    })
  }
  return entries
}
