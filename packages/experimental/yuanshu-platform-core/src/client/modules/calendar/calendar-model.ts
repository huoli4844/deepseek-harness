/** 日程契约模型：仅定义当前个人日历接口字段，不依赖界面、网络或本地存储。 */
export interface CalendarOption {
  readonly id: number
  readonly name: string
  readonly isDefault: boolean
}
/** 后台日程保留可编辑字段，状态和重复规则不推测取值。 */
export interface CalendarEvent {
  readonly id: number
  readonly calendarId: number
  readonly title: string
  readonly allDay: boolean
  readonly start: string
  readonly end: string
  readonly description: string
  readonly location: string
  readonly status: string
  readonly recurrenceRule: string
  readonly timezone: string
}
/** 固定页面编辑草稿；时间控件按北京时间录入。 */
export interface CalendarDraft {
  readonly calendarId: string
  readonly title: string
  readonly date: string
  readonly time: string
  readonly endDate: string
  readonly endTime: string
  readonly allDay: boolean
  readonly description: string
  readonly location: string
  readonly status: string
  readonly recurrenceRule: string
  readonly timezone: string
}
/** 日历网格中的一条真实日程。 */
export interface CalendarItem {
  readonly id: string
  readonly eventId: number
  readonly date: string
  readonly time?: string
  readonly title: string
  readonly status: string
  readonly readonly?: boolean
  readonly event: CalendarEvent
}
/** 弹窗操作状态；删除需要独立确认。 */
export type FormState = { readonly kind: 'add'; readonly date: string }
  | { readonly kind: 'edit' | 'delete'; readonly id: number } | undefined
