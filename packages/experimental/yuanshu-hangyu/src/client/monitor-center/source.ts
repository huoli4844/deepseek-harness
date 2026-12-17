/** 智能运营监控数据入口：当前只提供明确标注的场景演示快照，不读取业务接口。 */

import type {
  FlowNodeData, FlowStageData, MessageData, MonitorSnapshot, NodeKind, OrderData, MonitorStatus, SystemData,
} from './model.ts'

function node(
  id: string, label: string, kind: NodeKind, state: MonitorStatus, detail: string, owner: string,
): FlowNodeData {
  return { id, label, kind, state, detail, owner }
}

function stage(id: string, label: string, state: MonitorStatus, nodes: readonly FlowNodeData[]): FlowStageData {
  return { id, label, state, nodes }
}

const hy025: OrderData = {
  id: 'hy-025',
  code: 'HY-025',
  name: '新能源壳体协同订单',
  customer: '北京小米',
  dueDate: '2027-05-18',
  status: 'risk',
  progress: 76,
  currentStage: '生产',
  riskReason: '热处理工序阻塞 · 设备改派待人工确认，预计影响交付窗口 6 小时',
  impact: '影响后续焊接、终检与发运节点；同批次 2 道在制工序等待放行',
  owner: '计划部 · 王敏',
  nextAction: '确认热处理设备改派方案并通知设备部执行',
  stages: [
    stage('hy025-plan', '排单', 'done', [
      node('hy025-plan-agent', '计划智能体', 'agent', 'done', '已完成排程校验并确认生产窗口', '生产计划智能体'),
      node('hy025-plan-order', '订单评审', 'task', 'done', '订单已进入生产协同', '计划部 · 王敏'),
    ]),
    stage('hy025-material', '物料', 'done', [
      node('hy025-mat', '物料齐套', 'task', 'done', '齐套率 100%，关键物料已到线', '采购部 · 陈晨'),
    ]),
    stage('hy025-production', '生产', 'blocked', [
      node('hy025-cnc', '数控加工', 'equipment', 'done', '数控产线 A 已完成加工', '一厂 · 机加车间'),
      node('hy025-heat', '热处理', 'equipment', 'blocked', '热处理设备改派待人工确认，已阻塞 2 小时', '设备部 · 周锐'),
      node('hy025-weld', '焊接', 'task', 'pending', '等待热处理完成后进入焊接', '一厂 · 焊装车间'),
    ]),
    stage('hy025-quality', '质检', 'pending', [
      node('hy025-qc', '终检验收', 'person', 'pending', '等待质量工程师验收', '质量部 · 孙婷'),
    ]),
    stage('hy025-delivery', '交付', 'pending', [
      node('hy025-ship', '发运交付', 'logistics', 'pending', '待质检放行后安排发运', '物流部'),
    ]),
  ],
}

const hy018: OrderData = {
  id: 'hy-018',
  code: 'HY-018',
  name: '精密支承组件',
  customer: '上海汽车',
  dueDate: '2026-12-28',
  status: 'normal',
  progress: 92,
  currentStage: '质检',
  riskReason: '无阻塞项，终检验收进行中',
  impact: '按当前节拍可按时交付，无需额外协调',
  owner: '计划部 · 李哲',
  nextAction: '等待终检验收结果并确认放行',
  stages: [
    stage('hy018-plan', '排单', 'done', [
      node('hy018-plan-agent', '计划智能体', 'agent', 'done', '排程已确认', '生产计划智能体'),
    ]),
    stage('hy018-material', '物料', 'done', [
      node('hy018-mat', '物料齐套', 'task', 'done', '齐套校验通过', '采购部 · 陈晨'),
    ]),
    stage('hy018-production', '生产', 'done', [
      node('hy018-line', '产线 B 加工', 'equipment', 'done', '加工与自检完成', '二厂 · 机加车间'),
    ]),
    stage('hy018-quality', '质检', 'active', [
      node('hy018-qc', '终检验收', 'person', 'active', '终检进行中，预计 1 小时内完成', '质量部 · 孙婷'),
    ]),
    stage('hy018-delivery', '交付', 'pending', [
      node('hy018-ship', '发运交付', 'logistics', 'pending', '待终检放行后发运', '物流部'),
    ]),
  ],
}

const yd026: OrderData = {
  id: 'yd-026',
  code: 'YD-026',
  name: '发动机支架模拟订单',
  customer: '杭州工厂',
  dueDate: '2027-01-15',
  status: 'attention',
  progress: 46,
  currentStage: '排单',
  riskReason: '物料齐套待确认 · 关键物料到厂时间尚未回执',
  impact: '若物料回执延迟，将影响首批排产与交付确认',
  owner: '计划部 · 王敏',
  nextAction: '向采购确认关键物料到厂时间并锁定排产窗口',
  stages: [
    stage('yd026-plan', '排单', 'active', [
      node('yd026-plan', '排单确认', 'task', 'active', '等待计划员确认交期与产线分配', '计划部 · 王敏'),
    ]),
    stage('yd026-material', '物料', 'attention', [
      node('yd026-mat', '物料齐套', 'task', 'attention', '关键物料到厂时间待采购确认', '采购部 · 陈晨'),
    ]),
    stage('yd026-production', '生产', 'pending', []),
    stage('yd026-quality', '质检', 'pending', []),
    stage('yd026-delivery', '交付', 'pending', []),
  ],
}

const messages: readonly MessageData[] = [
  { id: 'msg-1', severity: 'high', summary: 'HY-025 热处理设备改派等待人工确认', entityId: 'hy-025', entityLabel: 'HY-025', time: '10:24', needsAction: true, handled: false },
  { id: 'msg-2', severity: 'medium', summary: 'HY-025 热处理阻塞已持续 2 小时，预计影响交付窗口', entityId: 'hy-025', entityLabel: 'HY-025', time: '10:12', needsAction: false, handled: false },
  { id: 'msg-3', severity: 'medium', summary: 'HY-018 终检报告待质量工程师确认', entityId: 'hy-018', entityLabel: 'HY-018', time: '09:58', needsAction: true, handled: false },
  { id: 'msg-4', severity: 'low', summary: '南昌 ERP 回执延迟 1.2 秒，系统已自动重试并恢复', entityId: 'sys-erp', entityLabel: '异构接入', time: '09:46', needsAction: false, handled: false },
  { id: 'msg-5', severity: 'medium', summary: 'YD-026 物料齐套结果待采购确认', entityId: 'yd-026', entityLabel: 'YD-026', time: '09:30', needsAction: true, handled: false },
]

const systems: readonly SystemData[] = [
  { id: 'sys-plc', name: '设备采集', state: 'normal', detail: '四厂 PLC / SCADA 采集正常', latency: '120ms' },
  { id: 'sys-erp', name: 'ERP', state: 'warning', detail: '南昌 ERP 回执延迟，已自动重试', latency: '1.2s' },
  { id: 'sys-mes', name: 'MES', state: 'normal', detail: '工单与工序回执正常', latency: '240ms' },
  { id: 'sys-qms', name: 'QMS', state: 'offline', detail: '质量接口尚未配置', latency: '— — —' },
]

/** 读取当前监控快照；演示模式固定返回同一份场景快照。 */
export function loadMonitorSnapshot(signal?: AbortSignal): Promise<MonitorSnapshot> {
  signal?.throwIfAborted()
  return Promise.resolve({
    meta: {
      mode: 'demo',
      scopeLabel: '航宇智造 · 全部工厂',
      shiftLabel: '白班 08:00–20:00',
      snapshotLabel: '演示场景快照 · 未接入实时业务数据',
    },
    orders: [hy025, hy018, yd026],
    messages,
    systems,
    closedToday: 5,
  })
}
