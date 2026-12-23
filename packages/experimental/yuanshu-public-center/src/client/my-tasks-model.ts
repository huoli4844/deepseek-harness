/**
 * 任务与待办插件领域模型。
 *
 * 本模块只定义类型与字面量联合，不含 React、网络请求、数据映射或界面文案，
 * 供数据层、视图模型层与展示层共享。
 */

/** 工作台投影中的事项类别。 */
export type WorkbenchItemKind = 'risk' | 'task'

/** 工作台事项的类别筛选值。 */
export type WorkbenchKindFilter = 'all' | WorkbenchItemKind

/** 面板页签标识。 */
export type PanelTabId = 'workbench' | 'local'

/** 宿主 `/yuanshu-workbench/home?section=assistant` 返回的单条风险或任务。 */
export interface WorkbenchItem {
  readonly kind: WorkbenchItemKind
  readonly id: number
  readonly title: string
  readonly code?: string | undefined
  readonly project?: string | undefined
  readonly owner?: string | undefined
  readonly deadline?: string | undefined
  readonly status?: string | undefined
}

/** 宿主投影核实的当前员工标识。 */
export interface WorkbenchEmployee {
  readonly tenantId: string
  readonly userId: number
}

/** 岗位工作台投影快照。 */
export interface WorkbenchHomeSnapshot {
  readonly name: string
  readonly employee?: WorkbenchEmployee | undefined
  readonly items: readonly WorkbenchItem[]
}

/** 岗位工作台事项读取结果；`stale` 表示响应返回前登录令牌或租户已切换。 */
export type WorkbenchTasksLoadResult =
  | { readonly state: 'ready'; readonly snapshot: WorkbenchHomeSnapshot }
  | { readonly state: 'login-required' }
  | { readonly state: 'denied' }
  | { readonly state: 'failure' }
  | { readonly state: 'stale' }

/** 岗位工作台事项数据源；可注入 fake 以测试加载与身份切换。 */
export interface WorkbenchTasksSource {
  /**
   * 读取当前岗位工作台投影。
   * @param signal - 请求取消信号。
   * @returns 当前岗位工作台投影或失败状态；请求被取消时抛出取消异常。
   */
  load(signal: AbortSignal): Promise<WorkbenchTasksLoadResult>
}
