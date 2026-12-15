/** 将航宇演示阶段映射为真实 OWL 节点和模拟活动，不读取会话或发起请求。 */
import type { EnterpriseGraph } from '../ontology/model.ts'
import { simulateActivation } from '../ontology/viewmodel.ts'
import type { OntologyActivity } from './model.ts'

const equipment = { code: 'S5', label: '设备与工装' }
const manufacturing = { code: 'C3', label: '制造' }
const quality = { code: 'S8', label: '不合格' }
const delivery = { code: 'C4', label: '交付与反馈' }

const stages = [
  { processes: [equipment], agents: ['设备保障'], path: ['异常接入', 'HT-02 温控诊断'] },
  { processes: [equipment, manufacturing], agents: ['设备保障', '排程协同', '订单履约'],
    path: ['影响核验', '核对后续工序与交付窗口'] },
  { processes: [equipment, manufacturing, quality], agents: ['设备保障', '排程协同', '订单履约', '质量保障', '跨厂协同'],
    path: ['联合复核', '核对 HT-03 候选炉次与质量放行条件'] },
  { processes: [equipment, manufacturing, quality, delivery], agents: ['设备保障', '排程协同', '订单履约', '质量保障', '跨厂协同'],
    path: ['HT-03 候选改派', '待生产与质量负责人复核'] },
]

/** 按固定间隔播放航宇热处理异常演示，在末段停留。 */
export const activityTiming = { stepMs: 1100, stageCount: stages.length }

/** 根据播放阶段计算去重后的本体节点数量及 SOP 路径。 */
export function activityViewModel(index: number | undefined, running: boolean, graph: EnterpriseGraph | undefined): OntologyActivity {
  const stage = index === undefined ? undefined : stages[index]
  if (!stage) return { phase: 'idle', activeNodes: undefined, metrics: [], processes: [], path: [] }

  const active = graph && new Set<number>()
  if (graph && active) {
    for (const process of stage.processes) {
      const seed = graph.nodes.findIndex(node => node.category === 'process' && node.label.startsWith(process.code + ' '))
      for (const id of simulateActivation(graph, seed)) active.add(id)
    }
  }
  return {
    phase: running ? 'running' : 'settled',
    activeNodes: active,
    metrics: [`本体激活 ${active?.size ?? '—'} 个`, `智能体调用 ${new Set(stage.agents).size} 个`],
    processes: stage.processes,
    path: ['CASE-025', ...stage.path],
  }
}
