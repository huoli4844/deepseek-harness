/** 绩效运行总览领域模型：周期时间节点、结果风险、口径说明与待接入占位；不依赖 React 或网络。 */

/** 周期时间节点状态：按日期与今天比较得到，不代表评分或审批是否完成。 */
export type HrPerformanceStageState = 'pending' | 'current' | 'done' | 'unknown'

/** 绩效周期的一个时间节点。 */
export interface HrPerformanceStage {
  readonly id: string
  readonly label: string
  readonly dateText: string
  readonly state: HrPerformanceStageState
  readonly stateLabel: string
  readonly remaining: string
}

/** 绩效运行总览指标卡。 */
export interface HrPerformanceKpi {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly note: string
  readonly tone: 'accent' | 'neutral' | 'warn'
}

/** 绩效待处理或风险项。 */
export interface HrPerformanceRisk {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly note: string
  readonly tone: 'warn' | 'neutral'
}

/** 尚无正式接口的绩效能力占位。 */
export interface HrPerformancePendingItem {
  readonly id: string
  readonly label: string
  readonly note: string
}

/** 绩效与培养的具体待办条目，可进入对应单据台账核对。 */
export interface HrPerformanceTodoItem {
  readonly key: string
  readonly type: string
  readonly target: string
  readonly detail: string
  readonly resource: 'performance-results' | 'performance-appeals' | 'improvement-plans'
  readonly keyword: string
  /** 原始记录标识，供详情弹窗在缺少检索关键字时定位单据。 */
  readonly recordId?: string | undefined
  readonly actionLabel: string
  readonly tone: 'warn' | 'neutral'
}

/** 绩效运行总览完整模型。 */
export interface HrPerformanceOverviewModel {
  readonly cycleTitle: string
  readonly cycleStatus: string
  readonly cycleId: string
  readonly hasCycle: boolean
  readonly stages: readonly HrPerformanceStage[]
  readonly stageNote: string
  readonly kpis: readonly HrPerformanceKpi[]
  readonly risks: readonly HrPerformanceRisk[]
  readonly riskNote: string
  readonly todos: readonly HrPerformanceTodoItem[]
  readonly todoNote: string
  readonly rules: readonly string[]
  readonly pending: readonly HrPerformancePendingItem[]
}
