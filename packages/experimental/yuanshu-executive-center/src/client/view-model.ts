/**
 * 经营工作台展示模型类型。
 *
 * 仅描述视图模型层输出的只读结构，不依赖 React、网络或数据抓取实现。
 */
import type { Availability, ExecutivePanelId } from './model.ts'

/** 带档位与业务来源的展示字段；值为 undefined 时必须渲染占位符。 */
export interface FieldModel<T> {
  readonly value: T | undefined
  readonly tier: Availability
  readonly source: string
}

/** 指标卡展示模型。 */
export interface MetricModel {
  readonly id: string
  readonly label: string
  readonly field: FieldModel<string>
}

/** 区域读取状态。 */
export type SectionState = 'ready' | 'denied' | 'failure'

/** 岗位与范围展示模型。 */
export interface ProfileModel {
  readonly state: SectionState
  readonly roles: readonly { readonly id: string; readonly name: string; readonly scope: string; readonly source: string }[]
  readonly workbench: FieldModel<string>
  readonly tenant: FieldModel<string>
  readonly capabilities: FieldModel<string>
  readonly rolesPlaceholder: FieldModel<string>
}

/** 每日简报展示模型。 */
export interface BriefingModel {
  readonly state: SectionState
  readonly rows: readonly { readonly id: string; readonly title: string; readonly detail: string }[]
  readonly placeholder: FieldModel<string>
}

/** 决策队列单条展示模型。 */
export interface DecisionItemModel {
  readonly id: string
  readonly title: string
  readonly detail: string
  readonly detailField: FieldModel<string>
  readonly source: string
}

/** 决策队列展示模型。 */
export interface DecisionsModel {
  readonly state: SectionState
  readonly query: string
  readonly total: number
  readonly filtered: number
  readonly items: readonly DecisionItemModel[]
  readonly selected: DecisionItemModel | undefined
  readonly placeholder: FieldModel<string>
  readonly filterEmptyNote: string
  readonly detailNote: string
}

/** 我的工作台展示模型。 */
export interface HomeMineModel {
  readonly profile: ProfileModel
  readonly briefing: BriefingModel
  readonly decisions: DecisionsModel
}

/** 指标分组展示模型。 */
export interface MetricGroupModel {
  readonly id: string
  readonly title: string
  readonly state: SectionState
  readonly note: string
  readonly metrics: readonly MetricModel[]
}

/** 单月销售签约额展示行。 */
export interface SalesMonthModel {
  readonly month: string
  readonly amount: string
}

/** 月度销售签约额展示模型。 */
export interface SalesMonthsModel {
  readonly state: SectionState
  readonly rows: readonly SalesMonthModel[]
  readonly placeholder: FieldModel<string>
  readonly note: string
}

/** 经营驾驶舱展示模型。 */
export interface CockpitModel {
  readonly groups: readonly MetricGroupModel[]
  readonly salesMonths: SalesMonthsModel
  readonly pending: readonly MetricModel[]
  readonly pendingNote: string
}

/** 工作台首页整体展示模型。 */
export interface HomeViewModel {
  readonly mine: HomeMineModel
  readonly cockpit: CockpitModel
}

/** 业务域展示卡。 */
export interface DomainCardModel {
  readonly id: string
  readonly title: string
  readonly workbenchLabel: string
  readonly panelId: ExecutivePanelId
  readonly description: string
  readonly state: SectionState
  readonly note: string
  readonly metrics: readonly MetricModel[]
}

/** 经营总览展示模型。 */
export interface OverviewModel {
  readonly domains: readonly DomainCardModel[]
  readonly operatingState: SectionState
  readonly operatingExtras: readonly MetricModel[]
  readonly operatingNote: string
  readonly salesMonths: SalesMonthsModel
  readonly flowPlaceholder: FieldModel<string>
  readonly flowNote: string
}

/** 风险或任务行展示模型。 */
export interface RiskItemModel {
  readonly id: string
  readonly title: string
  readonly meta: readonly { readonly label: string; readonly value: string }[]
}

/** 风险与协同展示模型。 */
export interface RisksViewModel {
  readonly crossState: SectionState
  readonly risks: readonly RiskItemModel[]
  readonly tasks: readonly RiskItemModel[]
  readonly risksPlaceholder: FieldModel<string>
  readonly tasksPlaceholder: FieldModel<string>
  readonly decisions: DecisionsModel
  readonly approvalsState: SectionState
  readonly approvals: readonly RiskItemModel[]
  readonly approvalsNote: string
}

/** 专题下钻入口卡。 */
export interface DrillCardModel {
  readonly id: string
  readonly title: string
  readonly workbenchLabel: string
  readonly panelId: ExecutivePanelId
  readonly description: string
}

/** 专题下钻展示模型。 */
export interface DrillViewModel {
  readonly cards: readonly DrillCardModel[]
  readonly note: string
}

/** 报告模板展示模型。 */
export interface ReportTemplateModel {
  readonly id: string
  readonly title: string
  readonly status: string
  readonly structure: string
  readonly note: string
}

/** 报告助手提示词。 */
export interface ReportPromptModel {
  readonly id: string
  readonly label: string
  readonly prompt: string
}

/** 经营报告展示模型。 */
export interface ReportsViewModel {
  readonly templates: readonly ReportTemplateModel[]
  readonly draftsPlaceholder: FieldModel<string>
  readonly draftsNote: string
  readonly caliber: readonly { readonly grade: 'A' | 'B' | 'C'; readonly title: string; readonly items: readonly string[] }[]
  readonly prompts: readonly ReportPromptModel[]
  readonly assistantNote: string
}

/** 经营工作台完整视图模型。 */
export interface ExecutiveViewModel {
  readonly home: HomeViewModel
  readonly overview: OverviewModel
  readonly risks: RisksViewModel
  readonly drill: DrillViewModel
  readonly reports: ReportsViewModel
  readonly loadedAt: string
}
