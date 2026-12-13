/** 人力管理分析模型；保留员工与项目用户两套身份，不做未经确认的跨表关联。 */
import type { BusinessRecord } from '../../shared/business-collection.ts'
import type { DecisionIssue, DecisionMetric } from '../../shared/management/model.ts'
import type { ArchiveRow } from '../../shared/ArchiveTable.tsx'
/** 单个数据源可独立失败，禁止将未授权数据当成零。 */
export type HumanRead<T> = { readonly state: 'ready'; readonly data: T }
  | { readonly state: 'loading' | 'denied' | 'failure' }
/** 某个项目的人员分配和工时证据。 */
export interface HumanProjectEvidence {
  readonly code: string
  readonly name: string
  readonly members: HumanRead<readonly BusinessRecord[]>
  readonly labor: HumanRead<readonly BusinessRecord[]>
}
/** 授权范围内完整读取的人力分析快照，仅驻留本次页面内存。 */
export interface HumanDecisionSnapshot {
  readonly people: HumanRead<readonly BusinessRecord[]>
  readonly runs: HumanRead<readonly BusinessRecord[]>
  readonly payroll: HumanRead<readonly BusinessRecord[]>
  readonly projects: HumanRead<readonly HumanProjectEvidence[]>
  readonly updated: string
}
/** 分析结果交给展示层，汇报不包含个人工资。 */
export interface HumanDecisionBoard {
  readonly month: string
  readonly coverage: string
  readonly metrics: readonly DecisionMetric[]
  readonly issues: readonly DecisionIssue[]
  readonly people: readonly ArchiveRow[]
  readonly assignments: readonly ArchiveRow[]
  readonly projects: readonly ArchiveRow[]
  readonly payroll: readonly ArchiveRow[]
  readonly report: string
}
