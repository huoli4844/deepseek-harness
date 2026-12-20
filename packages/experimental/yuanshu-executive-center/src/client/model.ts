/**
 * 经营工作台原始领域模型。
 *
 * 本模块只定义类型与字面量联合，不含 React、网络请求、数据映射或界面文案，
 * 供数据层、视图模型层与展示层共享。
 */

/** 字段成熟度档位：A 接口就绪、B 字段待定、C 待接入。 */
export type Availability = 'ready' | 'schema-pending' | 'not-connected'

/** 经营工作台可下钻的业务主面板标识。 */
export type ExecutivePanelId =
  | 'yuanshu-procurement-center'
  | 'yuanshu-material-center'
  | 'yuanshu-quality-center'
  | 'yuanshu-finance-center'
  | 'yuanshu-human-center'
  | 'yuanshu-project-management'

/** 一级页签标识。 */
export type ExecutiveTabId = 'home' | 'overview' | 'risks' | 'drill' | 'reports'

/** 工作台页签内的视图标识。 */
export type HomeSubTabId = 'mine' | 'cockpit' | 'flow'

/** 风险与协同页签内的视图标识。 */
export type RiskSubTabId = 'risks' | 'decisions' | 'approvals'

/** 单个接口的单项读取结果。 */
export type LoadResult<T> =
  | { readonly state: 'ready'; readonly data: T }
  | { readonly state: 'denied' }
  | { readonly state: 'failure' }

/** 宿主工作台投影中的通用两列记录。 */
export interface RawRow {
  readonly title: string
  readonly detail: string
}

/** 宿主 `/yuanshu-workbench/home` 的通用行投影。 */
export interface RawHomeRows {
  readonly name: string
  readonly rows: readonly RawRow[]
}

/** 宿主工作台风险或任务项。 */
export interface RawWorkItem {
  readonly kind: 'risk' | 'task'
  readonly id: number
  readonly title: string
  readonly code?: string | undefined
  readonly project?: string | undefined
  readonly owner?: string | undefined
  readonly deadline?: string | undefined
  readonly status?: string | undefined
}

/** 宿主工作台风险与任务投影。 */
export interface RawAssistant {
  readonly name: string
  readonly items: readonly RawWorkItem[]
}

/** 项目运营汇总中的项目卡。 */
export interface RawProjectCard {
  readonly code: string
  readonly name: string
  readonly stage?: string | undefined
  readonly status?: string | undefined
  readonly priority?: string | undefined
  readonly riskLevel?: string | undefined
  readonly managerName?: string | undefined
  readonly startDate?: string | undefined
  readonly endDate?: string | undefined
  readonly budgetAmount?: number | undefined
  readonly contractAmount?: number | undefined
  readonly progressPercent?: number | undefined
  readonly budgetTotal?: number | undefined
  readonly actualTotal?: number | undefined
  readonly laborHours?: number | undefined
  readonly laborCost?: number | undefined
  readonly milestoneTotal?: number | undefined
  readonly milestoneDone?: number | undefined
  readonly overdueMilestones?: number | undefined
  readonly nextMilestone?: { readonly name: string; readonly planDate?: string | undefined } | undefined
}

/** 项目运营汇总中的聚合指标。 */
export interface RawProjectMetrics {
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
  readonly laborHours?: number | undefined
  readonly laborCost?: number | undefined
  readonly contractTotal?: number | undefined
  readonly avgBudget?: number | undefined
  readonly nextNode?: { readonly name: string; readonly planDate: string; readonly project: string } | undefined
}

/** 项目运营分区投影。 */
export interface RawProjectOperations {
  readonly name: string
  readonly projects?: readonly RawProjectCard[] | undefined
  readonly metrics?: RawProjectMetrics | undefined
}

/** 财务项目组合快照字段，对应宿主 header-metrics?section=finance 的 finance 对象。 */
export interface RawFinanceSnapshot {
  readonly projectCount: number
  readonly activeProjects?: number | undefined
  readonly completedProjects?: number | undefined
  readonly budgetTotal?: number | undefined
  readonly contractAmount?: number | undefined
  readonly actualCost?: number | undefined
  readonly grossMargin?: number | undefined
  readonly paidTotal?: number | undefined
  readonly grossMarginRate?: number | undefined
  readonly committedTotal?: number | undefined
  readonly forecastTotal?: number | undefined
  readonly invoicedTotal?: number | undefined
  readonly laborHours?: number | undefined
}

/** 月度销售合同签约额。 */
export interface RawSalesMonth {
  readonly month: string
  readonly amount: number
}

/** 经营分析汇总字段，对应宿主 business-analysis 响应。 */
export interface RawOperatingOverview {
  readonly salesMonths?: readonly RawSalesMonth[] | undefined
  readonly customerRecords?: number | undefined
  readonly missingContacts?: number | undefined
  readonly supplierRecords?: number | undefined
  readonly materialRecords?: number | undefined
  readonly pendingSuppliers?: number | undefined
  readonly workCenters?: number | undefined
  readonly taskRecords?: number | undefined
  readonly riskRecords?: number | undefined
  readonly userRecords?: number | undefined
  readonly inventoryRecords?: number | undefined
  readonly inspectionRecords?: number | undefined
  readonly ncmOrders?: number | undefined
  readonly qualityExceptions?: number | undefined
  readonly employeeHeadcount?: number | undefined
  readonly monthlyDepartures?: number | undefined
  readonly contractDue60?: number | undefined
}

/** 岗位档案中的单个生效岗位与数据范围。 */
export interface RawExecutiveRole {
  readonly name: string
  readonly code?: string | undefined
  readonly scopeType?: string | undefined
  readonly department?: string | undefined
  readonly projectCount?: number | undefined
  readonly projectCodes: readonly string[]
}

/** 岗位与范围档案投影。 */
export interface RawExecutiveProfile {
  readonly workbenchName?: string | undefined
  readonly tenantName?: string | undefined
  readonly roles: readonly RawExecutiveRole[]
  readonly capabilities?: readonly string[] | undefined
}

/** DAG 审批任务或人工任务条目的只读投影。 */
export interface RawApprovalTask {
  readonly kind: 'approval' | 'human'
  readonly id: number
  readonly title: string
  readonly nodeLabel?: string | undefined
  readonly executionId?: string | undefined
  readonly status?: string | undefined
  readonly createdAt?: string | undefined
  readonly expiresAt?: string | undefined
  readonly approver?: string | undefined
}

/** 待审批任务集合。 */
export interface RawApprovals {
  readonly items: readonly RawApprovalTask[]
}

/** 经营工作台一次加载得到的全部原始结果。 */
export interface ExecutiveSnapshot {
  readonly profile: LoadResult<RawExecutiveProfile>
  readonly briefing: LoadResult<RawHomeRows>
  readonly decisions: LoadResult<RawHomeRows>
  readonly assistant: LoadResult<RawAssistant>
  readonly projectOperations: LoadResult<RawProjectOperations>
  readonly finance: LoadResult<RawFinanceSnapshot>
  readonly overview: LoadResult<RawOperatingOverview>
  readonly approvals: LoadResult<RawApprovals>
  readonly loadedAt: number
}

/** 数据源契约；测试注入假实现，不依赖真实网络。 */
export interface ExecutiveSource {
  /**
   * 读取当前员工授权范围内的经营工作台数据。
   * @param signal - 请求取消信号。
   * @returns 各来源独立降级后的快照。
   */
  load(signal: AbortSignal): Promise<ExecutiveSnapshot>
}
