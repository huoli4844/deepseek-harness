/** 工作台首页投影的数据契约与加载状态；只描述宿主返回字段，不访问网络或依赖 React。 */
import type { ProjectCardData } from './ProjectCardList.tsx'

/** 工作台首页返回的风险或任务条目。 */
export type ProjectHomeItem = {
  readonly kind: 'risk' | 'task'
  readonly id: number
  readonly title: string
  readonly code?: string
  readonly project?: string
  readonly owner?: string
  readonly deadline?: string
  readonly status?: string
}

/** 宿主对项目卡的聚合统计；字段缺失表示聚合未返回，不表示零。 */
export interface ProjectHomeMetrics {
  readonly total?: number | undefined
  readonly active?: number | undefined
  readonly closure?: number | undefined
  readonly completed?: number | undefined
  readonly budgetTotal?: number | undefined
  readonly actualTotal?: number | undefined
  readonly riskHigh?: number | undefined
  readonly riskMedium?: number | undefined
  readonly avgProgress?: number | undefined
  readonly milestoneDone?: number | undefined
  readonly milestoneTotal?: number | undefined
  readonly overdueMilestones?: number | undefined
  readonly overdueProjects?: number | undefined
  readonly nextNode?: { readonly name: string; readonly planDate: string; readonly project: string } | undefined
  readonly laborHours?: number | undefined
  readonly laborCost?: number | undefined
  readonly contractTotal?: number | undefined
  readonly avgBudget?: number | undefined
}

/** 宿主工作台首页响应；个人待办字段在岗位投影未返回时缺省。 */
export interface ProjectHome {
  readonly name: string
  readonly employee: { readonly tenantId: string; readonly userId: number }
  readonly rows: readonly { readonly title: string; readonly detail: string }[]
  readonly items: readonly ProjectHomeItem[]
  /** 项目管理分区的结构化项目卡；宿主 REST 聚合失败时缺省，回退 rows。 */
  readonly projects?: readonly ProjectCardData[] | undefined
  /** 宿主根据项目卡聚合的统计；聚合失败时缺省。 */
  readonly metrics?: ProjectHomeMetrics | undefined
  // 以下个人字段来自工作台岗位投影，宿主当前未转发时保持缺省；页面只读取实际返回值。
  readonly my_tasks?: unknown
  readonly my_task_stats?: unknown
  readonly risks?: unknown
  readonly gates?: unknown
  readonly milestones?: unknown
  readonly data_scope?: unknown
}

/** 首页加载状态；登录失效、授权同意、连接中与失败分别表达。 */
export type ProjectHomeState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'login' }
  | { readonly kind: 'connecting' }
  | { readonly kind: 'denied' }
  | { readonly kind: 'failure'; readonly status?: number; readonly upstream?: number; readonly detail?: string }
  | { readonly kind: 'consent'; readonly url: string }
  | { readonly kind: 'ready'; readonly home: ProjectHome }

/** 首页失败状态对应的文案键。 */
export type ProjectHomeFailureKey =
  | 'live.login' | 'live.denied' | 'live.busy' | 'live.connecting'
  | 'live.ratelimited' | 'live.serverError' | 'live.network' | 'live.failure'
