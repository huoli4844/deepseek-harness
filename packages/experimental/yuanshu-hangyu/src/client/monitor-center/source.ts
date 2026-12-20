/** 智能运营监控数据入口：当前只提供明确标注的场景演示快照，不读取业务接口。 */

import type {
  FlowNodeData, FlowStageData, MessageData, MonitorSnapshot, NodeKind, OrderData, MonitorStatus, SystemData,
} from './model.ts'
import { hangyuTranslate, type HangyuText } from '../locales.ts'

function node(
  id: string, label: string, kind: NodeKind, state: MonitorStatus, detail: string, owner: string,
): FlowNodeData {
  return { id, label, kind, state, detail, owner }
}

function stage(id: string, label: string, state: MonitorStatus, nodes: readonly FlowNodeData[]): FlowStageData {
  return { id, label, state, nodes }
}

function demoOrders(t: HangyuText): readonly OrderData[] {
  const hy025: OrderData = {
    id: 'hy-025',
    code: 'HY-025',
    name: t('monitor.demo.hy025.name'),
    customer: t('monitor.demo.hy025.customer'),
    dueDate: '2027-05-18',
    status: 'risk',
    progress: 76,
    currentStage: t('monitor.demo.hy025.currentStage'),
    riskReason: t('monitor.demo.hy025.riskReason'),
    impact: t('monitor.demo.hy025.impact'),
    owner: t('monitor.demo.owner.planWang'),
    nextAction: t('monitor.demo.hy025.nextAction'),
    stages: [
      stage('hy025-plan', t('monitor.demo.stage.plan'), 'done', [
        node('hy025-plan-agent', t('monitor.demo.label.planningAgent'), 'agent', 'done',
          t('monitor.demo.hy025.planAgent.detail'), t('monitor.demo.owner.planningAgent')),
        node('hy025-plan-order', t('monitor.demo.label.orderReview'), 'task', 'done',
          t('monitor.demo.hy025.orderReview.detail'), t('monitor.demo.owner.planWang')),
      ]),
      stage('hy025-material', t('monitor.demo.stage.material'), 'done', [
        node('hy025-mat', t('monitor.demo.label.materialKit'), 'task', 'done',
          t('monitor.demo.hy025.material.detail'), t('monitor.demo.owner.procurementChen')),
      ]),
      stage('hy025-production', t('monitor.demo.stage.production'), 'blocked', [
        node('hy025-cnc', t('monitor.demo.label.cncMachining'), 'equipment', 'done',
          t('monitor.demo.hy025.cnc.detail'), t('monitor.demo.owner.plant1Machining')),
        node('hy025-heat', t('monitor.demo.label.heatTreatment'), 'equipment', 'blocked',
          t('monitor.demo.hy025.heat.detail'), t('monitor.demo.owner.equipmentZhou')),
        node('hy025-weld', t('monitor.demo.label.welding'), 'task', 'pending',
          t('monitor.demo.hy025.weld.detail'), t('monitor.demo.owner.plant1Welding')),
      ]),
      stage('hy025-quality', t('monitor.demo.stage.quality'), 'pending', [
        node('hy025-qc', t('monitor.demo.label.finalInspection'), 'person', 'pending',
          t('monitor.demo.hy025.qc.detail'), t('monitor.demo.owner.qualitySun')),
      ]),
      stage('hy025-delivery', t('monitor.demo.stage.delivery'), 'pending', [
        node('hy025-ship', t('monitor.demo.label.shipping'), 'logistics', 'pending',
          t('monitor.demo.hy025.ship.detail'), t('monitor.demo.owner.logistics')),
      ]),
    ],
  }

  const hy018: OrderData = {
    id: 'hy-018',
    code: 'HY-018',
    name: t('monitor.demo.hy018.name'),
    customer: t('monitor.demo.hy018.customer'),
    dueDate: '2026-12-28',
    status: 'normal',
    progress: 92,
    currentStage: t('monitor.demo.hy018.currentStage'),
    riskReason: t('monitor.demo.hy018.riskReason'),
    impact: t('monitor.demo.hy018.impact'),
    owner: t('monitor.demo.owner.planLi'),
    nextAction: t('monitor.demo.hy018.nextAction'),
    stages: [
      stage('hy018-plan', t('monitor.demo.stage.plan'), 'done', [
        node('hy018-plan-agent', t('monitor.demo.label.planningAgent'), 'agent', 'done',
          t('monitor.demo.hy018.planAgent.detail'), t('monitor.demo.owner.planningAgent')),
      ]),
      stage('hy018-material', t('monitor.demo.stage.material'), 'done', [
        node('hy018-mat', t('monitor.demo.label.materialKit'), 'task', 'done',
          t('monitor.demo.hy018.material.detail'), t('monitor.demo.owner.procurementChen')),
      ]),
      stage('hy018-production', t('monitor.demo.stage.production'), 'done', [
        node('hy018-line', t('monitor.demo.label.lineBMachining'), 'equipment', 'done',
          t('monitor.demo.hy018.line.detail'), t('monitor.demo.owner.plant2Machining')),
      ]),
      stage('hy018-quality', t('monitor.demo.stage.quality'), 'active', [
        node('hy018-qc', t('monitor.demo.label.finalInspection'), 'person', 'active',
          t('monitor.demo.hy018.qc.detail'), t('monitor.demo.owner.qualitySun')),
      ]),
      stage('hy018-delivery', t('monitor.demo.stage.delivery'), 'pending', [
        node('hy018-ship', t('monitor.demo.label.shipping'), 'logistics', 'pending',
          t('monitor.demo.hy018.ship.detail'), t('monitor.demo.owner.logistics')),
      ]),
    ],
  }

  const yd026: OrderData = {
    id: 'yd-026',
    code: 'YD-026',
    name: t('monitor.demo.yd026.name'),
    customer: t('monitor.demo.yd026.customer'),
    dueDate: '2027-01-15',
    status: 'attention',
    progress: 46,
    currentStage: t('monitor.demo.yd026.currentStage'),
    riskReason: t('monitor.demo.yd026.riskReason'),
    impact: t('monitor.demo.yd026.impact'),
    owner: t('monitor.demo.owner.planWang'),
    nextAction: t('monitor.demo.yd026.nextAction'),
    stages: [
      stage('yd026-plan', t('monitor.demo.stage.plan'), 'active', [
        node('yd026-plan', t('monitor.demo.label.schedulingConfirm'), 'task', 'active',
          t('monitor.demo.yd026.plan.detail'), t('monitor.demo.owner.planWang')),
      ]),
      stage('yd026-material', t('monitor.demo.stage.material'), 'attention', [
        node('yd026-mat', t('monitor.demo.label.materialKit'), 'task', 'attention',
          t('monitor.demo.yd026.material.detail'), t('monitor.demo.owner.procurementChen')),
      ]),
      stage('yd026-production', t('monitor.demo.stage.production'), 'pending', []),
      stage('yd026-quality', t('monitor.demo.stage.quality'), 'pending', []),
      stage('yd026-delivery', t('monitor.demo.stage.delivery'), 'pending', []),
    ],
  }

  return [hy025, hy018, yd026]
}

function demoMessages(t: HangyuText): readonly MessageData[] {
  return [
    { id: 'msg-1', severity: 'high', summary: t('monitor.demo.msg1'), entityId: 'hy-025', entityLabel: 'HY-025', time: '10:24', needsAction: true, handled: false },
    { id: 'msg-2', severity: 'medium', summary: t('monitor.demo.msg2'), entityId: 'hy-025', entityLabel: 'HY-025', time: '10:12', needsAction: false, handled: false },
    { id: 'msg-3', severity: 'medium', summary: t('monitor.demo.msg3'), entityId: 'hy-018', entityLabel: 'HY-018', time: '09:58', needsAction: true, handled: false },
    { id: 'msg-4', severity: 'low', summary: t('monitor.demo.msg4'), entityId: 'sys-erp', entityLabel: t('monitor.demo.entity.external'), time: '09:46', needsAction: false, handled: false },
    { id: 'msg-5', severity: 'medium', summary: t('monitor.demo.msg5'), entityId: 'yd-026', entityLabel: 'YD-026', time: '09:30', needsAction: true, handled: false },
  ]
}

function demoSystems(t: HangyuText): readonly SystemData[] {
  return [
    { id: 'sys-plc', name: t('monitor.demo.system.equipment'), state: 'normal', detail: t('monitor.demo.system.equipmentDetail'), latency: '120ms' },
    { id: 'sys-erp', name: 'ERP', state: 'warning', detail: t('monitor.demo.system.erpDetail'), latency: '1.2s' },
    { id: 'sys-mes', name: 'MES', state: 'normal', detail: t('monitor.demo.system.mesDetail'), latency: '240ms' },
    { id: 'sys-qms', name: 'QMS', state: 'offline', detail: t('monitor.demo.system.qmsDetail'), latency: '— — —' },
  ]
}

/**
 * 读取当前监控快照；演示模式按活动语言返回同一份场景快照。
 * @param signal - 可选取消信号。
 * @param locale - 宿主活动语言 id；默认中文。
 * @returns 对应语言的场景快照。
 */
export function loadMonitorSnapshot(signal?: AbortSignal, locale = 'zh'): Promise<MonitorSnapshot> {
  signal?.throwIfAborted()
  const t: HangyuText = (key, params) => hangyuTranslate(locale, key, params)
  return Promise.resolve({
    meta: {
      mode: 'demo',
      scopeLabel: t('monitor.demo.meta.scope'),
      shiftLabel: t('monitor.demo.meta.shift'),
      snapshotLabel: t('monitor.demo.meta.snapshot'),
    },
    orders: demoOrders(t),
    messages: demoMessages(t),
    systems: demoSystems(t),
    closedToday: 5,
  })
}
