/**
 * 风险与协同视图模型：跨模块风险、关联任务、待决策事项与待审批说明。
 *
 * 纯函数，不依赖 React 或网络；只使用宿主已返回的结构化字段，缺失字段不推断。
 */
import type { ExecutiveSnapshot, RawApprovalTask, RawWorkItem } from '../model.ts'
import type { DecisionsModel, RiskItemModel, RisksViewModel } from '../view-model.ts'
import { SOURCES, fieldOf, sectionOf } from './metrics.ts'

/** 把宿主风险/任务项转换为带字段标签的展示模型。 */
function toRiskItem(item: RawWorkItem): RiskItemModel {
  const meta: { label: string; value: string }[] = []
  if (item.code !== undefined) meta.push({ label: '编号', value: item.code })
  if (item.project !== undefined) meta.push({ label: '项目', value: item.project })
  if (item.owner !== undefined) meta.push({ label: '负责人', value: item.owner })
  if (item.deadline !== undefined) meta.push({ label: '截止', value: item.deadline })
  if (item.status !== undefined) meta.push({ label: '状态', value: item.status })
  return { id: `${item.kind}-${item.id}`, title: item.title, meta }
}

function toApprovalItem(item: RawApprovalTask): RiskItemModel {
  const meta: { label: string; value: string }[] = [{
    label: '类型', value: item.kind === 'approval' ? 'DAG 审批任务' : 'DAG 人工任务',
  }]
  if (item.nodeLabel !== undefined) meta.push({ label: '节点', value: item.nodeLabel })
  if (item.executionId !== undefined) meta.push({ label: '执行', value: item.executionId })
  if (item.approver !== undefined) meta.push({ label: '审批人', value: item.approver })
  if (item.status !== undefined) meta.push({ label: '状态', value: item.status })
  if (item.createdAt !== undefined) meta.push({ label: '创建时间', value: item.createdAt })
  if (item.expiresAt !== undefined) meta.push({ label: '到期时间', value: item.expiresAt })
  return { id: `${item.kind}-${item.id}`, title: item.title, meta }
}

/**
 * 构造风险与协同展示模型。
 * @param snapshot - 已加载快照。
 * @param decisions - 复用决策队列展示模型。
 * @returns 风险与协同展示模型。
 */
export function buildRisksViewModel(snapshot: ExecutiveSnapshot, decisions: DecisionsModel): RisksViewModel {
  const crossState = sectionOf(snapshot.assistant)
  const items = snapshot.assistant.state === 'ready' ? snapshot.assistant.data.items : []
  const approvalsState = sectionOf(snapshot.approvals)
  return {
    crossState,
    risks: crossState === 'ready' ? items.filter(item => item.kind === 'risk').map(toRiskItem) : [],
    tasks: crossState === 'ready' ? items.filter(item => item.kind === 'task').map(toRiskItem) : [],
    risksPlaceholder: fieldOf(undefined, SOURCES.assistant),
    tasksPlaceholder: fieldOf(undefined, SOURCES.assistant),
    decisions,
    approvalsState,
    approvals: snapshot.approvals.state === 'ready' ? snapshot.approvals.data.items.map(toApprovalItem) : [],
    approvalsNote: '来源：DAG 审批任务与人工任务只读接口（需 system:dag:list 权限）；仅展示未完成任务，不提供审批按钮。',
  }
}
