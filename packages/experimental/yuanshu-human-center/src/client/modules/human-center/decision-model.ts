/** 人力管理分析模型；保留员工与项目用户两套身份，不做未经确认的跨表关联。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { DecisionIssue, DecisionMetric } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveRow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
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
/** 人员投入与负荷汇总：只统计可见项目账号，缺失数据保持 undefined，不推断全员无项目结论。 */
export interface HumanPeopleInvestment {
  /** 可见项目账号数（成员分配或工时记录中出现的项目账号）。 */
  readonly accounts: number | undefined
  /** 当前分配比例合计超过 100% 的账号数；成员归属不完整时为 undefined。 */
  readonly overloaded: number | undefined
  /** 已分配项目但所选期间未见已提交工时的账号数；数据不完整时为 undefined。 */
  readonly idle: number | undefined
  /** 所选期间已批准工时合计（小时）。 */
  readonly hours: number | undefined
  /** 所选期间已批准与已提交待审工时合计；为 0 时提示本期工时尚未录入或未同步。 */
  readonly recordedHours: number | undefined
  /** 已核实计价成本项目的工时成本合计（元）；没有可核实成本时为 undefined。 */
  readonly cost: number | undefined
  /** 已核实成本的项目数。 */
  readonly costProjects: number
  /** 可见项目总数。 */
  readonly totalProjects: number
  /** 项目工时与成员分配的读取覆盖说明。 */
  readonly coverage: string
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
  readonly peopleInvestment: HumanPeopleInvestment
  readonly report: string
}
