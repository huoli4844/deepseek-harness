/**
 * 风险与协同视图模型：跨模块风险、关联任务、待决策事项与待审批说明。
 *
 * 纯函数，不依赖 React 或网络；只使用宿主已返回的结构化字段，缺失字段不推断。
 */
import type { ExecutiveSnapshot, RawWorkItem } from '../model.ts'
import type { DecisionsModel, RiskItemModel, RisksViewModel } from '../view-model.ts'
import { SOURCES, fieldOf, pendingField, sectionOf } from './metrics.ts'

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

/**
 * 构造风险与协同展示模型。
 * @param snapshot - 已加载快照。
 * @param decisions - 复用决策队列展示模型。
 * @returns 风险与协同展示模型。
 */
export function buildRisksViewModel(snapshot: ExecutiveSnapshot, decisions: DecisionsModel): RisksViewModel {
  const crossState = sectionOf(snapshot.assistant)
  const items = snapshot.assistant.state === 'ready' ? snapshot.assistant.data.items : []
  return {
    crossState,
    risks: crossState === 'ready' ? items.filter(item => item.kind === 'risk').map(toRiskItem) : [],
    tasks: crossState === 'ready' ? items.filter(item => item.kind === 'task').map(toRiskItem) : [],
    risksPlaceholder: fieldOf(undefined, SOURCES.assistant),
    tasksPlaceholder: fieldOf(undefined, SOURCES.assistant),
    decisions,
    approvalsPlaceholder: pendingField('schema-pending', SOURCES.approvals),
    approvalsNote: '宿主当前未提供 DAG 审批任务与人工任务的同源只读代理，也未确认总经理岗位的查看与提交权限（system:dag:list 及结果字段，B 类）；页面不展示待审批列表，不提供审批按钮。',
  }
}
