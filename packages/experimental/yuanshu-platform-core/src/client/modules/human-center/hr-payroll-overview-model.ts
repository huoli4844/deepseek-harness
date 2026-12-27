/** 薪酬运行总览领域模型：发薪批次核对项、关键节点、风险与待接入占位；不依赖 React 或网络。 */

/** 发薪前核对项的派生状态；仅表示字段核对结果，不代表后台锁定结果。 */
export type HrPayrollCheckState = 'ok' | 'warn' | 'unknown'

/** 单个发薪前核对项。 */
export interface HrPayrollCheckItem {
  readonly id: string
  readonly label: string
  readonly state: HrPayrollCheckState
  readonly detail: string
  readonly note: string
}

/** 薪酬运行总览指标卡。 */
export interface HrPayrollKpi {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly note: string
  readonly tone: 'accent' | 'neutral' | 'warn'
}

/** 工资批次关键时间节点。 */
export interface HrPayrollMilestone {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly done: boolean
}

/** 薪酬待处理或风险项。 */
export interface HrPayrollRisk {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly note: string
  readonly tone: 'warn' | 'neutral'
}

/** 尚无正式接口的薪酬能力占位。 */
export interface HrPayrollPendingItem {
  readonly id: string
  readonly label: string
  readonly note: string
}

/** 薪酬发薪前具体待办条目，可进入员工工资明细或差异任务台账核对。 */
export interface HrPayrollTodoItem {
  readonly key: string
  readonly type: string
  readonly target: string
  readonly detail: string
  readonly resource: 'payroll-items' | 'payroll-variance-tasks'
  readonly keyword: string
  /** 原始记录标识，供详情弹窗在缺少检索关键字时定位单据。 */
  readonly recordId?: string | undefined
  readonly actionLabel: string
  readonly tone: 'warn' | 'neutral'
}

/** 薪酬运行总览完整模型。 */
export interface HrPayrollOverviewModel {
  readonly runTitle: string
  readonly runStatus: string
  readonly hasRun: boolean
  readonly checks: readonly HrPayrollCheckItem[]
  readonly kpis: readonly HrPayrollKpi[]
  readonly milestones: readonly HrPayrollMilestone[]
  readonly risks: readonly HrPayrollRisk[]
  readonly riskNote: string
  readonly todos: readonly HrPayrollTodoItem[]
  readonly todoNote: string
  readonly rules: readonly string[]
  readonly pending: readonly HrPayrollPendingItem[]
}
