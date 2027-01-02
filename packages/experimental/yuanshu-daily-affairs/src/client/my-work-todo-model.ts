/**
 * 待办汇总表格领域模型：统一描述插件待办与本机待办行的状态、来源、筛选与概览统计。
 *
 * 只定义类型与字面量联合，不含 React、网络请求、数据映射或界面文案。
 */
import type { PluginWorkItemTone } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 事项状态筛选标识。 */
export type MyWorkTodoStatusFilter = 'all' | 'pending' | 'today' | 'overdue' | 'done'

/** 事项生命周期状态。 */
export type MyWorkTodoLifecycle = 'pending' | 'today' | 'overdue' | 'done'

/** 待办汇总表中的单条事项。 */
export interface MyWorkTodoRow {
  readonly key: string
  readonly title: string
  readonly sourceKey: string
  readonly sourceLabel: string
  /** 业务状态文本，例如“待检验”“已审批待付款”。 */
  readonly businessStatus: string
  readonly lifecycle: MyWorkTodoLifecycle
  readonly lifecycleLabel: string
  readonly dueDate?: string | undefined
  readonly summary: string
  readonly meta: string
  readonly tone: PluginWorkItemTone
  readonly panelId?: string | undefined
  readonly localId?: string | undefined
  readonly done: boolean
}

/** 筛选项及其真实数量。 */
export interface MyWorkTodoFilterOption {
  readonly id: string
  readonly label: string
  readonly count?: number | undefined
}

/** 顶部概览卡片。 */
export interface MyWorkTodoKpi {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly detail: string
  readonly tone: 'neutral' | 'success' | 'warning' | 'danger'
}

/** 最近关注卡片中的一条事项。 */
export interface MyWorkTodoAttention {
  readonly key: string
  readonly sourceLabel: string
  readonly title: string
  readonly summary: string
  readonly meta: string
  readonly panelId?: string | undefined
}

/** 待办汇总表格视图模型。 */
export interface MyWorkTodoModel {
  readonly loading: boolean
  readonly rows: readonly MyWorkTodoRow[]
  readonly statusFilter: MyWorkTodoStatusFilter
  readonly sourceFilter: string
  readonly query: string
  readonly statusFilters: readonly MyWorkTodoFilterOption[]
  readonly sourceFilters: readonly MyWorkTodoFilterOption[]
  readonly kpis: readonly MyWorkTodoKpi[]
  readonly attention: readonly MyWorkTodoAttention[]
  readonly incompleteCount: number
  readonly sourceCount: number
  readonly localFailed: boolean
  readonly emptyText: string
}
