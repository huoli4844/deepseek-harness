/** 人力中心展示模型：只定义员工结构、司龄和最近变更的可见字段，不依赖 React 或网络。 */
import type { HrMetricCard } from './lifecycle-viewmodel.ts'

/** 人员状态或司龄的一项统计。 */
export interface HumanDistributionPoint {
  readonly label: string
  readonly count: number
}

/** 一条可展示的生命周期事件。 */
export interface HumanEvent {
  readonly id: number
  readonly employee: string
  /** 员工主档标识；用于从生命周期事件打开员工 360。 */
  readonly employeeKey?: string | undefined
  readonly status: string
  readonly date: string
}

/** 按生命周期最近变更日期聚合的人员变更数量。 */
export interface HumanEventTrendPoint {
  readonly date: string
  readonly count: number
}

/** 人力中心完整视图模型。 */
export interface HumanBoard {
  readonly cards: readonly HrMetricCard[]
  readonly workforce: readonly HumanDistributionPoint[] | undefined
  readonly tenure: readonly HumanDistributionPoint[] | undefined
  readonly events: readonly HumanEvent[] | undefined
  readonly eventTrend: readonly HumanEventTrendPoint[] | undefined
}

/** 单据概览行：总数是记录数，不用于推算人员人数。 */
export interface HumanRecordItem {
  readonly label: string
  readonly total: number | undefined
  readonly state: 'ready' | 'denied' | 'failure'
}
