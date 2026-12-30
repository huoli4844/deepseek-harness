/** 项目管理工作台的页签与展示类型；不依赖 React、网络或平台凭据。 */

/** 顶部一级页签。 */
export type WorkbenchTab = 'home' | 'overview' | 'tasks' | 'risks' | 'delivery' | 'docs' | 'equipment'
/** 工作台视图子页签。 */
export type HomeView = 'mine' | 'analysis' | 'flow'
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

/** 数据状态：ready 数据已接入但暂无记录、pending 明细暂未提供、not-connected 暂未开放。 */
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

/** 个人事项行，context 为带入项目助手的对象描述，projectName 用于下钻时匹配项目上下文。 */
export interface PersonalRow {
  readonly key: string
  readonly title: string
  readonly fields: readonly PersonalField[]
  readonly context: string
  readonly projectName?: string | undefined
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

/** 我的事项视图模型。 */
export interface PersonalWorkbenchView {
  readonly stats: readonly PersonalStats[]
  readonly statsAvailable: boolean
  readonly sections: readonly PersonalSection[]
  readonly hasPersonalField: boolean
}

/** 我的事项各分组数量文案，未返回字段时标注暂未提供。 */
export interface PersonalCounts {
  readonly tasks: string
  readonly risks: string
  readonly gates: string
  readonly milestones: string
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

/** 设备工时记录：字段来自设备工时查询接口的正式请求字段，不补充未定义字段。 */
export interface EquipmentHoursItem {
  readonly id: string
  readonly equipmentId?: string | undefined
  readonly stepId?: string | undefined
  readonly start?: string | undefined
  readonly end?: string | undefined
  readonly minutes?: number | undefined
  readonly reason?: string | undefined
}

/** 设备工时读取结果；空列表与读取失败严格分开。 */
export interface EquipmentHoursResult {
  readonly items: readonly EquipmentHoursItem[]
  readonly total?: number | undefined
  readonly error?: string | undefined
}
