/**
 * 「我的工作」待办汇总领域模型：描述插件待办读取结果与展示模型。
 *
 * 只定义类型，不含 React、网络请求、数据映射或界面文案。
 */
import type {
  MyWorkContributionData,
  MyWorkContributionEntry,
  PluginWorkItemTone,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 单个插件贡献的读取结果。 */
export interface MyWorkItemsSourceEntry {
  readonly contribution: MyWorkContributionEntry
  readonly data: MyWorkContributionData
}

/** 待办汇总中的单条事项。 */
export interface MyWorkAggregateItem {
  readonly key: string
  readonly contributionId: string
  readonly contributionTitle: string
  readonly panelId: string
  readonly title: string
  readonly status: string
  readonly summary: string
  readonly meta: string
  readonly tone: PluginWorkItemTone
  readonly dueDate?: string | undefined
  readonly done: boolean
}

/** 按插件分组的待办汇总。 */
export interface MyWorkAggregateGroup {
  readonly id: string
  readonly title: string
  readonly panelId: string
  readonly openLabel: string
  readonly state: MyWorkContributionData['state']
  readonly stateText?: string | undefined
  readonly emptyText?: string | undefined
  readonly items: readonly MyWorkAggregateItem[]
}

/** 插件筛选项；来源未就绪时 count 为 undefined。 */
export interface MyWorkAggregateFilter {
  readonly id: string
  readonly label: string
  readonly count?: number | undefined
}

/** 待办汇总视图模型。 */
export interface MyWorkAggregateModel {
  /** 各插件待办仍在汇总时为 true，此时不展示半成品数据，避免界面持续跳动。 */
  readonly loading: boolean
  readonly filter: string
  readonly query: string
  readonly filters: readonly MyWorkAggregateFilter[]
  readonly groups: readonly MyWorkAggregateGroup[]
  readonly totalCount?: number | undefined
  readonly sourceCount: number
  readonly incompleteCount: number
  readonly emptyText: string
}
