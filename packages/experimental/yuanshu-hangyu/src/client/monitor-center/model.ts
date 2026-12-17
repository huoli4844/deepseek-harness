/** 智能运营监控领域模型：只定义快照与展示模型类型，不处理接口、渲染或页面状态。 */

/** 订单、流程节点与系统共用的运行状态。 */
export type MonitorStatus = 'normal' | 'attention' | 'risk' | 'blocked' | 'pending' | 'done' | 'active'

/** 流程节点的业务类型。 */
export type NodeKind =
  | 'agent' | 'task' | 'equipment' | 'person' | 'department'
  | 'decision' | 'input' | 'output' | 'logistics'

/** 中央态势区域的视图模式。 */
export type ViewMode = 'overview' | 'current' | 'exceptions'

/** 数据模式；当前版本明确使用场景演示数据。 */
export type MonitorDataMode = 'demo'

/** 页面顶部展示的数据口径与范围。 */
export interface MonitorMeta {
  readonly mode: MonitorDataMode
  readonly scopeLabel: string
  readonly shiftLabel: string
  readonly snapshotLabel: string
}

/** 单个流程节点。 */
export interface FlowNodeData {
  readonly id: string
  readonly label: string
  readonly kind: NodeKind
  readonly state: MonitorStatus
  readonly detail: string
  readonly owner: string
}

/** 订单链路上的一个阶段。 */
export interface FlowStageData {
  readonly id: string
  readonly label: string
  readonly state: MonitorStatus
  readonly nodes: readonly FlowNodeData[]
}

/** 一笔被监控的订单及其阶段链路。 */
export interface OrderData {
  readonly id: string
  readonly code: string
  readonly name: string
  readonly customer: string
  readonly dueDate: string
  readonly status: MonitorStatus
  readonly progress: number
  readonly currentStage: string
  readonly riskReason: string
  readonly impact: string
  readonly owner: string
  readonly nextAction: string
  readonly stages: readonly FlowStageData[]
}

/** 待办与消息流中的一条记录。 */
export interface MessageData {
  readonly id: string
  readonly severity: 'high' | 'medium' | 'low'
  readonly summary: string
  readonly entityId: string
  readonly entityLabel: string
  readonly time: string
  readonly needsAction: boolean
  readonly handled: boolean
}

/** 异构系统接入状态。 */
export interface SystemData {
  readonly id: string
  readonly name: string
  readonly state: 'normal' | 'warning' | 'offline'
  readonly detail: string
  readonly latency: string
}

/** 一次监控页面加载得到的完整快照。 */
export interface MonitorSnapshot {
  readonly meta: MonitorMeta
  readonly orders: readonly OrderData[]
  readonly messages: readonly MessageData[]
  readonly systems: readonly SystemData[]
  readonly closedToday: number
}

/** 当前选中的对象；节点归属于某笔订单。 */
export interface MonitorSelection {
  readonly kind: 'order' | 'node'
  readonly id: string
}

/** 容器持有的查看状态。 */
export interface MonitorViewState {
  readonly viewMode: ViewMode
  readonly selection: MonitorSelection
  readonly query: string
  readonly messageScope: 'action' | 'all'
}

/** 语义色调，由展示层映射为设计 token。 */
export type Tone = 'neutral' | 'success' | 'warn' | 'danger' | 'info'

/** 顶部概览指标。 */
export interface KpiItem {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly hint: string
  readonly tone: Tone
}

/** 左侧监控队列中的订单行。 */
export interface OrderRowView {
  readonly id: string
  readonly code: string
  readonly name: string
  readonly dueDate: string
  readonly statusLabel: string
  readonly tone: Tone
  readonly progress: number
  readonly progressLabel: string
  readonly currentStage: string
  readonly riskReason: string
  readonly owner: string
  readonly selected: boolean
}

/** 流程节点展示模型。 */
export interface NodeView {
  readonly id: string
  readonly label: string
  readonly kindLabel: string
  readonly glyph: string
  readonly stateLabel: string
  readonly tone: Tone
  readonly detail: string
  readonly owner: string
  readonly selected: boolean
}

/** 阶段展示模型。 */
export interface StageView {
  readonly id: string
  readonly label: string
  readonly tone: Tone
  readonly stateLabel: string
  readonly nodes: readonly NodeView[]
}

/** 当前订单的完整链路。 */
export interface FlowView {
  readonly orderId: string
  readonly code: string
  readonly name: string
  readonly statusLabel: string
  readonly tone: Tone
  readonly progressLabel: string
  readonly stages: readonly StageView[]
}

/** 全景模式中的订单泳道。 */
export interface LaneView {
  readonly orderId: string
  readonly code: string
  readonly name: string
  readonly statusLabel: string
  readonly tone: Tone
  readonly progressLabel: string
  readonly currentStage: string
  readonly riskReason: string
  readonly selected: boolean
  readonly stages: readonly { readonly id: string; readonly label: string; readonly tone: Tone }[]
}

/** 异常视图中的节点卡片。 */
export interface ExceptionView {
  readonly nodeId: string
  readonly orderId: string
  readonly orderCode: string
  readonly label: string
  readonly kindLabel: string
  readonly glyph: string
  readonly detail: string
  readonly owner: string
  readonly stateLabel: string
  readonly tone: Tone
  readonly selected: boolean
}

/** 消息中心展示行。 */
export interface MessageView {
  readonly id: string
  readonly summary: string
  readonly entityId: string
  readonly entityLabel: string
  readonly time: string
  readonly severityLabel: string
  readonly tone: Tone
  readonly needsAction: boolean
  readonly handled: boolean
}

/** 系统接入展示行。 */
export interface SystemView {
  readonly id: string
  readonly name: string
  readonly stateLabel: string
  readonly tone: Tone
  readonly detail: string
  readonly latency: string
}

/** 右侧详情面板模型。 */
export interface DetailView {
  readonly kind: 'order' | 'node'
  readonly title: string
  readonly subtitle: string
  readonly badgeLabel: string
  readonly tone: Tone
  readonly progressLabel?: string
  readonly progress?: number
  readonly noticeTitle?: string
  readonly noticeText?: string
  readonly nextAction?: string
  readonly owner: string
  readonly rows: readonly { readonly label: string; readonly value: string }[]
  readonly timeline: readonly { readonly id: string; readonly time: string; readonly summary: string; readonly tone: Tone }[]
  readonly actionNote: string
}

/** 页面一次渲染所需的完整展示模型。 */
export interface MonitorViewModel {
  readonly meta: MonitorMeta
  readonly kpis: readonly KpiItem[]
  readonly orders: readonly OrderRowView[]
  readonly flow?: FlowView
  readonly lanes: readonly LaneView[]
  readonly exceptions: readonly ExceptionView[]
  readonly messages: readonly MessageView[]
  readonly messageCounts: { readonly action: number; readonly all: number }
  readonly systems: readonly SystemView[]
  readonly detail: DetailView
  readonly selectedOrderId?: string
  readonly pendingCount: number
}
