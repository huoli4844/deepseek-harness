/** 绩效深化办理模型：双维评分与调用关系、月度目标与评分维度、改进任务与补救补发。 */

/** 运行摘要中的单个指标卡。 */
export interface HrDeepStat {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly note: string
  readonly tone: 'accent' | 'neutral' | 'warn'
}

/** 绩效周期下拉选项。 */
export interface HrScoringCycleOption {
  readonly value: string
  readonly label: string
}

/** 评分任务与调用关系表格行。 */
export interface HrScoringAssignmentRow {
  readonly id: string
  readonly employee: string
  readonly scorer: string
  readonly scorerType: string
  readonly center: string
  readonly weight: string
  readonly status: string
  readonly statusRaw: string
}

/** 双维评分单表格行。 */
export interface HrScoringSheetRow {
  readonly id: string
  readonly employee: string
  readonly scorer: string
  readonly businessScore: string
  readonly managementScore: string
  readonly totalScore: string
  readonly facts: string
  readonly factsMissing: boolean
  readonly veto: string
  readonly vetoFlag: boolean
  readonly status: string
  readonly statusRaw: string
  readonly submittedAt: string
}

/** 双维评分与调用关系总览模型。 */
export interface HrPerformanceScoringModel {
  readonly cycleOptions: readonly HrScoringCycleOption[]
  readonly cycleId: string
  readonly cycleLabel: string
  readonly cycleStatus: string
  readonly stats: readonly HrDeepStat[]
  readonly assignments: readonly HrScoringAssignmentRow[]
  readonly sheets: readonly HrScoringSheetRow[]
  readonly riskNote: string
  readonly note: string
}

/** 月度目标表格行。 */
export interface HrPerformanceGoalRow {
  readonly id: string
  readonly employee: string
  readonly goalTitle: string
  readonly targetDescription: string
  readonly baseline: string
  readonly target: string
  readonly measureUnit: string
  readonly weight: string
  readonly evidenceRequirement: string
  readonly status: string
  readonly statusRaw: string
}

/** 评分维度明细表格行。 */
export interface HrPerformanceDimensionRow {
  readonly id: string
  readonly employee: string
  readonly dimensionCode: string
  readonly dimensionName: string
  readonly score: string
  readonly weight: string
  readonly evidence: string
  readonly evidenceMissing: boolean
  readonly sheetStatus: string
  readonly sheetStatusRaw: string
}

/** 月度目标与评分维度模型。 */
export interface HrPerformanceGoalsModel {
  readonly stats: readonly HrDeepStat[]
  readonly goals: readonly HrPerformanceGoalRow[]
  readonly dimensions: readonly HrPerformanceDimensionRow[]
  readonly riskNote: string
  readonly note: string
}

/** 改进任务表格行。 */
export interface HrImprovementTaskRow {
  readonly id: string
  readonly planNo: string
  readonly employee: string
  readonly title: string
  readonly taskType: string
  readonly acceptanceStandard: string
  readonly dueDate: string
  readonly status: string
  readonly evidenceRef: string
  readonly overdue: boolean
}

/** 补救与补发表格行。 */
export interface HrRecoveryRow {
  readonly id: string
  readonly recoveryNo: string
  readonly employee: string
  readonly planNo: string
  readonly deductionPeriod: string
  readonly deductionBase: string
  readonly annualCap: string
  readonly requested: string
  readonly approved: string
  readonly redline: string
  readonly eligibility: string
  readonly status: string
  readonly paidAt: string
}

/** 改进任务与补救补发总览模型。 */
export interface HrPerformanceRecoveryModel {
  readonly stats: readonly HrDeepStat[]
  readonly tasks: readonly HrImprovementTaskRow[]
  readonly recoveries: readonly HrRecoveryRow[]
  readonly riskNote: string
  readonly note: string
}

/** 薪酬科目明细表格行。 */
export interface HrPayrollComponentRow {
  readonly id: string
  readonly componentName: string
  readonly componentCode: string
  readonly amount: string
  readonly sourceType: string
  readonly sourceRef: string
  readonly employee: string
  readonly runLabel: string
  readonly status: string
  readonly statusRaw: string
  readonly unmatched: boolean
}

/** 薪酬科目明细模型。 */
export interface HrPayrollComponentsModel {
  readonly stats: readonly HrDeepStat[]
  readonly rows: readonly HrPayrollComponentRow[]
  readonly riskNote: string
  readonly note: string
}
