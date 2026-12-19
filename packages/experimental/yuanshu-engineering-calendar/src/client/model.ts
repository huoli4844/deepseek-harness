/**
 * 工程日历插件领域模型：定义面板视图、工作台投影条目与数据源结果。
 *
 * 本模块只包含类型与字面量联合，不依赖 React、网络请求、存储或界面文案。
 */

/** 面板顶部视图标识。 */
export type PanelViewId = 'personal' | 'workbench'

/** 岗位工作台投影中的事项类别。 */
export type WorkbenchItemKind = 'risk' | 'task'

/** 日历端点返回的里程碑行；`detail` 保留宿主投影原始文本。 */
export interface WorkbenchCalendarMilestone {
  readonly title: string
  readonly detail: string
}

/** 风险任务端点返回的单条风险或任务。 */
export interface WorkbenchCalendarItem {
  readonly kind: WorkbenchItemKind
  readonly id: number
  readonly title: string
  readonly code?: string | undefined
  readonly project?: string | undefined
  readonly owner?: string | undefined
  readonly deadline?: string | undefined
  readonly status?: string | undefined
}

/** 单个投影分区的读取结果；分区之间独立降级，不互相伪造数据。 */
export type SectionLoadResult<T> =
  | { readonly state: 'ready'; readonly data: T }
  | { readonly state: 'login-required' }
  | { readonly state: 'denied' }
  | { readonly state: 'failure' }

/** 工作台日程快照：里程碑与风险任务两个分区各自的结果。 */
export interface WorkbenchCalendarSnapshot {
  readonly calendar: SectionLoadResult<readonly WorkbenchCalendarMilestone[]>
  readonly assistant: SectionLoadResult<readonly WorkbenchCalendarItem[]>
}

/** 工作台日程整体读取结果；`stale` 表示响应返回前登录令牌或租户已切换。 */
export type WorkbenchCalendarLoadResult =
  | { readonly state: 'ready'; readonly snapshot: WorkbenchCalendarSnapshot }
  | { readonly state: 'login-required' }
  | { readonly state: 'failure' }
  | { readonly state: 'stale' }

/** 工作台日程只读数据源；可注入 fake 以测试读取、失败与身份切换。 */
export interface WorkbenchCalendarSource {
  /**
   * 读取当前员工的里程碑与风险任务投影。
   * @param signal - 请求取消信号。
   * @returns 读取结果；请求被取消时抛出取消异常。
   */
  load(signal: AbortSignal): Promise<WorkbenchCalendarLoadResult>
}
