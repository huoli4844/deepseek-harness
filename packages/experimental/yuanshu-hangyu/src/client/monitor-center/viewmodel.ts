/** 智能运营监控视图模型：把快照转换为纯展示模型，不依赖 React、网络或浏览器状态。 */

import type {
  DetailView, ExceptionView, FlowNodeData, FlowView, KpiItem, LaneView, MessageView, MonitorSelection,
  MonitorSnapshot, MonitorStatus, MonitorViewState, MonitorViewModel, NodeKind, OrderData, OrderRowView,
  StageView, SystemView, Tone,
} from './model.ts'
import { defaultHangyuText, type HangyuLocaleKey, type HangyuText } from '../locales.ts'

const STATUS_KEY: Readonly<Record<MonitorStatus, HangyuLocaleKey>> = {
  normal: 'monitor.status.normal',
  attention: 'monitor.status.attention',
  risk: 'monitor.status.risk',
  blocked: 'monitor.status.blocked',
  pending: 'monitor.status.pending',
  done: 'monitor.status.done',
  active: 'monitor.status.active',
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

const KIND_KEY: Readonly<Record<NodeKind, { readonly label: HangyuLocaleKey; readonly glyph: HangyuLocaleKey }>> = {
  agent: { label: 'monitor.kind.agent.label', glyph: 'monitor.kind.agent.glyph' },
  task: { label: 'monitor.kind.task.label', glyph: 'monitor.kind.task.glyph' },
  equipment: { label: 'monitor.kind.equipment.label', glyph: 'monitor.kind.equipment.glyph' },
  person: { label: 'monitor.kind.person.label', glyph: 'monitor.kind.person.glyph' },
  department: { label: 'monitor.kind.department.label', glyph: 'monitor.kind.department.glyph' },
  decision: { label: 'monitor.kind.decision.label', glyph: 'monitor.kind.decision.glyph' },
  input: { label: 'monitor.kind.input.label', glyph: 'monitor.kind.input.glyph' },
  output: { label: 'monitor.kind.output.label', glyph: 'monitor.kind.output.glyph' },
  logistics: { label: 'monitor.kind.logistics.label', glyph: 'monitor.kind.logistics.glyph' },
}

const SEVERITY_TONE: Readonly<Record<'high' | 'medium' | 'low', Tone>> = {
  high: 'danger',
  medium: 'warn',
  low: 'info',
}

const SEVERITY_KEY: Readonly<Record<'high' | 'medium' | 'low', HangyuLocaleKey>> = {
  high: 'monitor.severity.high',
  medium: 'monitor.severity.medium',
  low: 'monitor.severity.low',
}

const SYSTEM_KEY: Readonly<Record<'normal' | 'warning' | 'offline', {
  readonly label: HangyuLocaleKey
  readonly tone: Tone
}>> = {
  normal: { label: 'monitor.system.normal', tone: 'success' },
  warning: { label: 'monitor.system.warning', tone: 'warn' },
  offline: { label: 'monitor.system.offline', tone: 'neutral' },
}

function statusLabel(status: MonitorStatus, t: HangyuText): string {
  return t(STATUS_KEY[status])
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

function buildKpis(snapshot: MonitorSnapshot, t: HangyuText): readonly KpiItem[] {
  const highRisk = snapshot.orders.filter(order => order.status === 'risk' || order.status === 'blocked').length
  const pending = snapshot.messages.filter(message => message.needsAction && !message.handled).length
  const systemIssues = snapshot.systems.filter(system => system.state !== 'normal').length
  const exceptionNodes = snapshot.orders.reduce((total, order) => total + order.stages.reduce(
    (count, stage) => count + stage.nodes.filter(node => node.state === 'blocked' || node.state === 'attention').length, 0), 0)
  return [
    { id: 'orders', label: t('monitor.kpi.orders'), value: String(snapshot.orders.length), hint: t('monitor.kpi.ordersHint'), tone: 'neutral' },
    { id: 'risk', label: t('monitor.kpi.risk'), value: String(highRisk), hint: t('monitor.kpi.riskHint'), tone: highRisk > 0 ? 'danger' : 'success' },
    { id: 'exceptions', label: t('monitor.kpi.exceptions'), value: String(exceptionNodes), hint: t('monitor.kpi.exceptionsHint'), tone: exceptionNodes > 0 ? 'warn' : 'success' },
    { id: 'pending', label: t('monitor.kpi.pending'), value: String(pending), hint: t('monitor.kpi.pendingHint'), tone: pending > 0 ? 'warn' : 'success' },
    { id: 'systems', label: t('monitor.kpi.systems'), value: String(systemIssues), hint: t('monitor.kpi.systemsHint'), tone: systemIssues > 0 ? 'warn' : 'success' },
    { id: 'closed', label: t('monitor.kpi.closed'), value: String(snapshot.closedToday), hint: t('monitor.kpi.closedHint'), tone: 'success' },
  ]
}

function buildOrderRows(
  orders: readonly OrderData[], selectedOrderId: string | undefined, query: string, t: HangyuText,
): readonly OrderRowView[] {
  return orders.filter(order => orderMatches(order, query)).map(order => ({
    id: order.id,
    code: order.code,
    name: order.name,
    dueDate: order.dueDate,
    statusLabel: statusLabel(order.status, t),
    tone: toneOf(order.status),
    progress: order.progress,
    progressLabel: `${String(order.progress)}%`,
    currentStage: order.currentStage,
    riskReason: order.riskReason,
    owner: order.owner,
    selected: order.id === selectedOrderId,
  }))
}

function buildNodeView(node: FlowNodeData, selection: MonitorSelection, t: HangyuText): StageView['nodes'][number] {
  const meta = KIND_KEY[node.kind]
  return {
    id: node.id,
    label: node.label,
    kindLabel: t(meta.label),
    glyph: t(meta.glyph),
    stateLabel: statusLabel(node.state, t),
    tone: toneOf(node.state),
    detail: node.detail,
    owner: node.owner,
    selected: selection.kind === 'node' && selection.id === node.id,
  }
}

function buildFlow(order: OrderData | undefined, selection: MonitorSelection, t: HangyuText): FlowView | undefined {
  if (order === undefined) return undefined
  return {
    orderId: order.id,
    code: order.code,
    name: order.name,
    statusLabel: statusLabel(order.status, t),
    tone: toneOf(order.status),
    progressLabel: `${String(order.progress)}%`,
    stages: order.stages.map(stage => ({
      id: stage.id,
      label: stage.label,
      tone: toneOf(stage.state),
      stateLabel: statusLabel(stage.state, t),
      nodes: stage.nodes.map(node => buildNodeView(node, selection, t)),
    })),
  }
}

function buildLanes(
  orders: readonly OrderData[], selectedOrderId: string | undefined, query: string, t: HangyuText,
): readonly LaneView[] {
  return orders.filter(order => orderMatches(order, query)).map(order => ({
    orderId: order.id,
    code: order.code,
    name: order.name,
    statusLabel: statusLabel(order.status, t),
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

function buildExceptions(
  snapshot: MonitorSnapshot, selection: MonitorSelection, query: string, t: HangyuText,
): readonly ExceptionView[] {
  const rows: ExceptionView[] = []
  for (const order of snapshot.orders) {
    for (const stage of order.stages) {
      for (const node of stage.nodes) {
        if (node.state !== 'blocked' && node.state !== 'attention') continue
        if (!nodeMatches(node, query) && !orderMatches(order, query)) continue
        const meta = KIND_KEY[node.kind]
        rows.push({
          nodeId: node.id,
          orderId: order.id,
          orderCode: order.code,
          label: node.label,
          kindLabel: t(meta.label),
          glyph: t(meta.glyph),
          detail: node.detail,
          owner: node.owner,
          stateLabel: statusLabel(node.state, t),
          tone: toneOf(node.state),
          selected: selection.kind === 'node' && selection.id === node.id,
        })
      }
    }
  }
  return rows
}

function buildMessages(
  snapshot: MonitorSnapshot, state: MonitorViewState, selectedOrderId: string | undefined, t: HangyuText,
): {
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
      severityLabel: t(SEVERITY_KEY[message.severity]),
      tone: SEVERITY_TONE[message.severity],
      needsAction: message.needsAction,
      handled: message.handled,
      selected: selectedOrderId === message.entityId,
    })),
  }
}

function buildSystems(snapshot: MonitorSnapshot, t: HangyuText): readonly SystemView[] {
  return snapshot.systems.map((system) => {
    const meta = SYSTEM_KEY[system.state]
    return {
      id: system.id,
      name: system.name,
      stateLabel: t(meta.label),
      tone: meta.tone,
      detail: system.detail,
      latency: system.latency,
    }
  })
}

function buildOrderDetail(order: OrderData, t: HangyuText): DetailView {
  return {
    kind: 'order',
    title: `${order.code} · ${order.name}`,
    subtitle: t('monitor.detail.subtitle', { customer: order.customer, dueDate: order.dueDate }),
    badgeLabel: statusLabel(order.status, t),
    tone: toneOf(order.status),
    progress: order.progress,
    progressLabel: `${String(order.progress)}%`,
    noticeTitle: t(order.status === 'risk' || order.status === 'attention' ? 'monitor.detail.riskReason' : 'monitor.detail.notes'),
    noticeText: order.riskReason,
    nextAction: order.nextAction,
    owner: order.owner,
    rows: [
      { label: t('monitor.detail.currentStage'), value: order.currentStage },
      { label: t('monitor.detail.owner'), value: order.owner },
      { label: t('monitor.detail.impact'), value: order.impact },
      { label: t('monitor.detail.nextStep'), value: order.nextAction },
    ],
    timeline: [],
    actionNote: t('monitor.detail.actionNote'),
  }
}

function buildNodeDetail(selection: MonitorSelection, snapshot: MonitorSnapshot, t: HangyuText): DetailView | undefined {
  const found = findNodeSelection(snapshot, selection)
  if (found === undefined) return undefined
  const meta = KIND_KEY[found.node.kind]
  return {
    kind: 'node',
    title: found.node.label,
    subtitle: `${found.order.code} · ${found.node.owner}`,
    badgeLabel: statusLabel(found.node.state, t),
    tone: toneOf(found.node.state),
    noticeTitle: t('monitor.detail.nodeNotes'),
    noticeText: found.node.detail,
    owner: found.node.owner,
    rows: [
      { label: t('monitor.detail.nodeType'), value: t(meta.label) },
      { label: t('monitor.detail.orderField'), value: `${found.order.code} · ${found.order.name}` },
      { label: t('monitor.detail.owner'), value: found.node.owner },
      { label: t('monitor.detail.stage'), value: found.order.stages.find(stage => stage.id === found.stageId)?.label ?? '—' },
    ],
    timeline: [],
    actionNote: t('monitor.detail.actionNote'),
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

function placeholderDetail(t: HangyuText): DetailView {
  return {
    kind: 'order',
    title: '— — —',
    subtitle: t('monitor.detail.noSelection'),
    badgeLabel: t('monitor.detail.notConnected'),
    tone: 'neutral',
    owner: '— — —',
    rows: [],
    timeline: [],
    actionNote: t('monitor.detail.selectPrompt'),
  }
}

/**
 * 计算当前查看状态对应的完整展示模型。
 * @param snapshot - 当前监控快照。
 * @param state - 当前视图模式、选中项、搜索词和消息范围。
 * @param t - 文案翻译函数；默认中文。
 * @returns 页面渲染所需的展示模型。
 */
export function buildMonitorViewModel(
  snapshot: MonitorSnapshot, state: MonitorViewState, t: HangyuText = defaultHangyuText,
): MonitorViewModel {
  const query = state.query.trim().toLocaleLowerCase()
  const selectedOrderId = selectedOrderIdOf(snapshot, state.selection)
  const selectedOrder = snapshot.orders.find(order => order.id === selectedOrderId)
  const nodeFound = findNodeSelection(snapshot, state.selection)
  const nodeDetail = nodeFound === undefined ? undefined : buildNodeDetail(state.selection, snapshot, t)
  const fallbackOrder = selectedOrder ?? snapshot.orders[0]
  const baseDetail = nodeDetail ?? (fallbackOrder === undefined ? placeholderDetail(t) : buildOrderDetail(fallbackOrder, t))
  const detail = withTimeline(baseDetail, snapshot, nodeFound?.order.id ?? selectedOrder?.id)
  const messages = buildMessages(snapshot, state, selectedOrderId, t)
  const flow = state.viewMode === 'current' ? buildFlow(selectedOrder, state.selection, t) : undefined
  const pendingCount = messages.counts.action
  return {
    meta: snapshot.meta,
    kpis: buildKpis(snapshot, t),
    orders: buildOrderRows(snapshot.orders, selectedOrderId, query, t),
    ...(flow === undefined ? {} : { flow }),
    lanes: buildLanes(snapshot.orders, selectedOrderId, query, t),
    exceptions: buildExceptions(snapshot, state.selection, query, t),
    messages: messages.rows,
    messageCounts: messages.counts,
    systems: buildSystems(snapshot, t),
    detail,
    ...(selectedOrderId === undefined ? {} : { selectedOrderId }),
    pendingCount,
  }
}
