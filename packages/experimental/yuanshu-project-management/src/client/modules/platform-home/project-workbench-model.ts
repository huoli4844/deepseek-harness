/** 项目管理工作台的页签与展示类型；不依赖 React、网络或平台凭据。 */

/** 顶部一级页签。 */
export type WorkbenchTab = 'home' | 'overview' | 'tasks' | 'risks' | 'delivery' | 'docs'
/** 工作台视图子页签。 */
export type HomeView = 'mine' | 'analysis'
/** 项目总览子页签。 */
export type OverviewView = 'projects' | 'milestones'
/** 任务与执行子页签。 */
export type TasksView = 'tasks' | 'gates'
/** 风险与变更子页签。 */
export type RisksView = 'risks' | 'changes' | 'engineering'
/** 交付与验收子页签。 */
export type DeliveryView = 'deliveries' | 'acceptances'
/** 文档与流程子页签。 */
export type DocsView = 'documents' | 'controlled' | 'sop'

/** 数据成熟度：A 接口就绪待抓样、B 字段待定、C 待接入。 */
export type DataStatus = 'ready' | 'pending' | 'not-connected'

/** 指标卡展示值；缺失值保持 undefined，由展示层按占位规则呈现。 */
export interface MetricView {
  readonly key: string
  readonly label: string
  readonly value?: string | undefined
  readonly hint?: string | undefined
  readonly status: DataStatus
  readonly source: string
}

/** 关注事项行。 */
export interface AttentionView {
  readonly key: string
  readonly label: string
  readonly value?: string | undefined
  readonly hint?: string | undefined
  readonly status: DataStatus
  readonly source: string
}

/** 个人事项字段；缺值保留 undefined。 */
export interface PersonalField {
  readonly label: string
  readonly value?: string | undefined
}

/** 个人事项行，context 为带入项目助手的对象描述。 */
export interface PersonalRow {
  readonly key: string
  readonly title: string
  readonly fields: readonly PersonalField[]
  readonly context: string
}

/** 个人待办分组；state 区分宿主返回了数组与未返回该字段。 */
export interface PersonalSection {
  readonly key: 'tasks' | 'risks' | 'gates' | 'milestones'
  readonly title: string
  readonly state: 'available' | 'unavailable'
  readonly rows: readonly PersonalRow[]
}

/** 我的任务统计项。 */
export interface PersonalStats {
  readonly label: string
  readonly value?: string | undefined
}

/** 我的工作台视图模型。 */
export interface PersonalWorkbenchView {
  readonly stats: readonly PersonalStats[]
  readonly statsAvailable: boolean
  readonly sections: readonly PersonalSection[]
  readonly hasPersonalField: boolean
}

/** 受控文档行：字段对齐 doclib 已核实的 controlled-documents 响应（id、code、name）。 */
export interface ControlledDocumentRow {
  readonly id: string
  readonly code: string
  readonly name: string
}

/** 受控文档分页读取结果；空列表与失败严格分开。 */
export interface ControlledDocumentsResult {
  readonly rows: readonly ControlledDocumentRow[]
  readonly total?: number | undefined
  readonly error?: string | undefined
}
