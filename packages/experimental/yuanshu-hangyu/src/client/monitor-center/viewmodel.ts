/** 智能运营监控视图模型：把快照转换为纯展示模型，不依赖 React、网络或浏览器状态。 */

import type {
  DetailView, ExceptionView, FlowNodeData, FlowView, KpiItem, LaneView, MessageView, MonitorSelection,
  MonitorSnapshot, MonitorStatus, MonitorViewState, MonitorViewModel, NodeKind, OrderData, OrderRowView,
  StageView, SystemView, Tone,
} from './model.ts'

const STATUS_LABEL: Readonly<Record<MonitorStatus, string>> = {
  normal: '正常',
  attention: '关注',
  risk: '风险',
  blocked: '阻塞',
  pending: '待执行',
  done: '已完成',
  active: '进行中',
}

const STATUS_TONE: Readonly<Record<MonitorStatus, Tone>> = {
  normal: 'success',
  attention: 'warn',
  risk: 'danger',
  blocked: 'danger',
  pending: 'neutral',
  done: 'success',
  active: 'info',
}

const KIND_META: Readonly<Record<NodeKind, { readonly label: string; readonly glyph: string }>> = {
  agent: { label: '智能体', glyph: '智' },
  task: { label: '任务', glyph: '任' },
  equipment: { label: '设备', glyph: '设' },
  person: { label: '人员', glyph: '人' },
  department: { label: '部门', glyph: '部' },
  decision: { label: '判断', glyph: '判' },
  input: { label: '输入', glyph: '入' },
  output: { label: '输出', glyph: '出' },
  logistics: { label: '物流', glyph: '物' },
}

const SEVERITY_TONE: Readonly<Record<'high' | 'medium' | 'low', Tone>> = {
  high: 'danger',
  medium: 'warn',
  low: 'info',
}

const SEVERITY_LABEL: Readonly<Record<'high' | 'medium' | 'low', string>> = {
  high: '高优先级',
  medium: '需关注',
  low: '系统消息',
}

const SYSTEM_META: Readonly<Record<'normal' | 'warning' | 'offline', { readonly label: string; readonly tone: Tone }>> = {
  normal: { label: '正常', tone: 'success' },
  warning: { label: '延迟', tone: 'warn' },
  offline: { label: '待接入', tone: 'neutral' },
}

function statusLabel(status: MonitorStatus): string {
  return STATUS_LABEL[status]
}

function toneOf(status: MonitorStatus): Tone {
  return STATUS_TONE[status]
}

function nodeMatches(node: FlowNodeData, query: string): boolean {
  return query === ''
    || `${node.label} ${node.kind} ${node.detail} ${node.owner}`.toLocaleLowerCase().includes(query)
}

function orderMatches(order: OrderData, query: string): boolean {
  return query === ''
    || `${order.code} ${order.name} ${order.customer} ${order.owner} ${order.riskReason} ${order.currentStage}`
      .toLocaleLowerCase().includes(query)
}

function findNodeSelection(snapshot: MonitorSnapshot, selection: MonitorSelection): {
  readonly order: OrderData
  readonly node: FlowNodeData
  readonly stageId: string
} | undefined {
  if (selection.kind !== 'node') return undefined
  for (const order of snapshot.orders) {
    for (const stage of order.stages) {
      const node = stage.nodes.find(item => item.id === selection.id)
      if (node !== undefined) return { order, node, stageId: stage.id }
    }
  }
  return undefined
}

function selectedOrderIdOf(snapshot: MonitorSnapshot, selection: MonitorSelection): string | undefined {
  if (selection.kind === 'order') {
    return snapshot.orders.some(order => order.id === selection.id) ? selection.id : snapshot.orders[0]?.id
  }
  return findNodeSelection(snapshot, selection)?.order.id ?? snapshot.orders[0]?.id
}

function buildKpis(snapshot: MonitorSnapshot): readonly KpiItem[] {
  const highRisk = snapshot.orders.filter(order => order.status === 'risk' || order.status === 'blocked').length
  const pending = snapshot.messages.filter(message => message.needsAction && !message.handled).length
  const systemIssues = snapshot.systems.filter(system => system.state !== 'normal').length
  const exceptionNodes = snapshot.orders.reduce((total, order) => total + order.stages.reduce(
    (count, stage) => count + stage.nodes.filter(node => node.state === 'blocked' || node.state === 'attention').length, 0), 0)
  return [
    { id: 'orders', label: '监控订单', value: String(snapshot.orders.length), hint: '场景快照', tone: 'neutral' },
    { id: 'risk', label: '高风险订单', value: String(highRisk), hint: '优先处理', tone: highRisk > 0 ? 'danger' : 'success' },
    { id: 'exceptions', label: '异常流程节点', value: String(exceptionNodes), hint: '阻塞或关注', tone: exceptionNodes > 0 ? 'warn' : 'success' },
    { id: 'pending', label: '待我处理', value: String(pending), hint: '待人工确认', tone: pending > 0 ? 'warn' : 'success' },
    { id: 'systems', label: '系统接入异常', value: String(systemIssues), hint: 'ERP 延迟 · QMS 待接入', tone: systemIssues > 0 ? 'warn' : 'success' },
    { id: 'closed', label: '今日已闭环', value: String(snapshot.closedToday), hint: '演示统计', tone: 'success' },
  ]
}

function buildOrderRows(orders: readonly OrderData[], selectedOrderId: string | undefined, query: string): readonly OrderRowView[] {
  return orders.filter(order => orderMatches(order, query)).map(order => ({
    id: order.id,
    code: order.code,
    name: order.name,
    dueDate: order.dueDate,
    statusLabel: statusLabel(order.status),
    tone: toneOf(order.status),
    progress: order.progress,
    progressLabel: `${String(order.progress)}%`,
    currentStage: order.currentStage,
    riskReason: order.riskReason,
    owner: order.owner,
    selected: order.id === selectedOrderId,
  }))
}

function buildNodeView(node: FlowNodeData, selection: MonitorSelection): StageView['nodes'][number] {
  const meta = KIND_META[node.kind]
  return {
    id: node.id,
    label: node.label,
    kindLabel: meta.label,
    glyph: meta.glyph,
    stateLabel: statusLabel(node.state),
    tone: toneOf(node.state),
    detail: node.detail,
    owner: node.owner,
    selected: selection.kind === 'node' && selection.id === node.id,
  }
}

function buildFlow(order: OrderData | undefined, selection: MonitorSelection): FlowView | undefined {
  if (order === undefined) return undefined
  return {
    orderId: order.id,
    code: order.code,
    name: order.name,
    statusLabel: statusLabel(order.status),
    tone: toneOf(order.status),
    progressLabel: `${String(order.progress)}%`,
    stages: order.stages.map(stage => ({
      id: stage.id,
      label: stage.label,
      tone: toneOf(stage.state),
      stateLabel: statusLabel(stage.state),
      nodes: stage.nodes.map(node => buildNodeView(node, selection)),
    })),
  }
}

function buildLanes(orders: readonly OrderData[], selectedOrderId: string | undefined, query: string): readonly LaneView[] {
  return orders.filter(order => orderMatches(order, query)).map(order => ({
    orderId: order.id,
    code: order.code,
    name: order.name,
    statusLabel: statusLabel(order.status),
    tone: toneOf(order.status),
    progressLabel: `${String(order.progress)}%`,
    currentStage: order.currentStage,
    riskReason: order.riskReason,
    selected: order.id === selectedOrderId,
    stages: order.stages.map(stage => ({
      id: stage.id,
      label: stage.label,
      tone: toneOf(stage.state),
    })),
  }))
}

function buildExceptions(snapshot: MonitorSnapshot, selection: MonitorSelection, query: string): readonly ExceptionView[] {
  const rows: ExceptionView[] = []
  for (const order of snapshot.orders) {
    for (const stage of order.stages) {
      for (const node of stage.nodes) {
        if (node.state !== 'blocked' && node.state !== 'attention') continue
        if (!nodeMatches(node, query) && !orderMatches(order, query)) continue
        const meta = KIND_META[node.kind]
        rows.push({
          nodeId: node.id,
          orderId: order.id,
          orderCode: order.code,
          label: node.label,
          kindLabel: meta.label,
          glyph: meta.glyph,
          detail: node.detail,
          owner: node.owner,
          stateLabel: statusLabel(node.state),
          tone: toneOf(node.state),
          selected: selection.kind === 'node' && selection.id === node.id,
        })
      }
    }
  }
  return rows
}

function buildMessages(snapshot: MonitorSnapshot, state: MonitorViewState, selectedOrderId: string | undefined): {
  readonly rows: readonly MessageView[]
  readonly counts: { readonly action: number; readonly all: number }
} {
  const query = state.query.trim().toLocaleLowerCase()
  const all = snapshot.messages.filter(message =>
    query === '' || `${message.summary} ${message.entityLabel}`.toLocaleLowerCase().includes(query))
  const visible = state.messageScope === 'action'
    ? all.filter(message => message.needsAction && !message.handled)
    : all
  return {
    counts: {
      action: snapshot.messages.filter(message => message.needsAction && !message.handled).length,
      all: snapshot.messages.length,
    },
    rows: visible.map(message => ({
      id: message.id,
      summary: message.summary,
      entityId: message.entityId,
      entityLabel: message.entityLabel,
      time: message.time,
      severityLabel: SEVERITY_LABEL[message.severity],
      tone: SEVERITY_TONE[message.severity],
      needsAction: message.needsAction,
      handled: message.handled,
      selected: selectedOrderId === message.entityId,
    })),
  }
}

function buildSystems(snapshot: MonitorSnapshot): readonly SystemView[] {
  return snapshot.systems.map((system) => {
    const meta = SYSTEM_META[system.state]
    return {
      id: system.id,
      name: system.name,
      stateLabel: meta.label,
      tone: meta.tone,
      detail: system.detail,
      latency: system.latency,
    }
  })
}

function buildOrderDetail(order: OrderData): DetailView {
  return {
    kind: 'order',
    title: `${order.code} · ${order.name}`,
    subtitle: `客户 ${order.customer} · 交期 ${order.dueDate}`,
    badgeLabel: statusLabel(order.status),
    tone: toneOf(order.status),
    progress: order.progress,
    progressLabel: `${String(order.progress)}%`,
    noticeTitle: order.status === 'risk' || order.status === 'attention' ? '风险原因' : '运行说明',
    noticeText: order.riskReason,
    nextAction: order.nextAction,
    owner: order.owner,
    rows: [
      { label: '当前阶段', value: order.currentStage },
      { label: '责任人', value: order.owner },
      { label: '影响范围', value: order.impact },
      { label: '下一步', value: order.nextAction },
    ],
    timeline: [],
    actionNote: '演示场景未接入写操作，以下按钮仅展示动作位置。',
  }
}

function buildNodeDetail(selection: MonitorSelection, snapshot: MonitorSnapshot): DetailView | undefined {
  const found = findNodeSelection(snapshot, selection)
  if (found === undefined) return undefined
  const meta = KIND_META[found.node.kind]
  return {
    kind: 'node',
    title: found.node.label,
    subtitle: `${found.order.code} · ${found.node.owner}`,
    badgeLabel: statusLabel(found.node.state),
    tone: toneOf(found.node.state),
    noticeTitle: '节点说明',
    noticeText: found.node.detail,
    owner: found.node.owner,
    rows: [
      { label: '节点类型', value: meta.label },
      { label: '所属订单', value: `${found.order.code} · ${found.order.name}` },
      { label: '责任人', value: found.node.owner },
      { label: '所属阶段', value: found.order.stages.find(stage => stage.id === found.stageId)?.label ?? '—' },
    ],
    timeline: [],
    actionNote: '演示场景未接入写操作，以下按钮仅展示动作位置。',
  }
}

function withTimeline(detail: DetailView, snapshot: MonitorSnapshot, entityId: string | undefined): DetailView {
  if (entityId === undefined) return detail
  const timeline = snapshot.messages
    .filter(message => message.entityId === entityId)
    .map(message => ({
      id: message.id,
      time: message.time,
      summary: message.summary,
      tone: SEVERITY_TONE[message.severity],
    }))
  return timeline.length === 0 ? detail : { ...detail, timeline }
}

function placeholderDetail(): DetailView {
  return {
    kind: 'order',
    title: '— — —',
    subtitle: '待选择监控对象',
    badgeLabel: '待接入',
    tone: 'neutral',
    owner: '— — —',
    rows: [],
    timeline: [],
    actionNote: '请选择订单或流程节点查看详情。',
  }
}

/** 计算当前查看状态对应的完整展示模型。 */
export function buildMonitorViewModel(snapshot: MonitorSnapshot, state: MonitorViewState): MonitorViewModel {
  const query = state.query.trim().toLocaleLowerCase()
  const selectedOrderId = selectedOrderIdOf(snapshot, state.selection)
  const selectedOrder = snapshot.orders.find(order => order.id === selectedOrderId)
  const nodeFound = findNodeSelection(snapshot, state.selection)
  const nodeDetail = nodeFound === undefined ? undefined : buildNodeDetail(state.selection, snapshot)
  const fallbackOrder = selectedOrder ?? snapshot.orders[0]
  const baseDetail = nodeDetail ?? (fallbackOrder === undefined ? placeholderDetail() : buildOrderDetail(fallbackOrder))
  const detail = withTimeline(baseDetail, snapshot, nodeFound?.order.id ?? selectedOrder?.id)
  const messages = buildMessages(snapshot, state, selectedOrderId)
  const flow = state.viewMode === 'current' ? buildFlow(selectedOrder, state.selection) : undefined
  const pendingCount = messages.counts.action
  return {
    meta: snapshot.meta,
    kpis: buildKpis(snapshot),
    orders: buildOrderRows(snapshot.orders, selectedOrderId, query),
    ...(flow === undefined ? {} : { flow }),
    lanes: buildLanes(snapshot.orders, selectedOrderId, query),
    exceptions: buildExceptions(snapshot, state.selection, query),
    messages: messages.rows,
    messageCounts: messages.counts,
    systems: buildSystems(snapshot),
    detail,
    ...(selectedOrderId === undefined ? {} : { selectedOrderId }),
    pendingCount,
  }
}
