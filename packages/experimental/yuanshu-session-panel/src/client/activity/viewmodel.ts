/** 将被触发的本体决策流程与实际智能体调用数量映射为面板活动快照，不访问 React 或网络。 */
import type { EnterpriseGraph } from '../ontology/model.ts'
import { matchEnterpriseNodeHits, matchFlowNodeHits } from '../ontology/turn-hits.ts'
import type { MentionMessage } from '../ontology-flow/mentions.ts'
import type { OntologyFlow } from '../ontology-flow/model.ts'
import type { OntologyActivity } from './model.ts'
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'

/**
 * 根据运行状态、本体流程、当前轮次对话与实际智能体数量计算运行快照。
 * 本体激活数量、节点标签和 SOP 路径来自实际命中的本体决策流程，智能体调用数量来自实际调用的智能体与子智能体。
 * @param running - 会话是否正在运行。
 * @param graph - 企业本体图谱，用于计算图谱高亮节点。
 * @param flows - 已加载的本体决策流程；尚未加载时为 undefined。
 * @param messages - 当前轮次对话文本。
 * @param agentCount - 当前轮次实际调用的智能体数量，包含主智能体，至少为 1。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 面板活动快照。
 */
export function activityViewModel(
  running: boolean, graph: EnterpriseGraph | undefined,
  flows?: readonly OntologyFlow[], messages?: readonly MentionMessage[],
  agentCount = 1, t: SessionPanelText = defaultSessionPanelText,
): OntologyActivity {
  const hits = flows === undefined || messages === undefined ? [] : matchFlowNodeHits(flows, messages)
  const entities: string[] = []
  const seen = new Set<string>()
  for (const hit of hits) {
    if (seen.has(hit.nodeName)) continue
    seen.add(hit.nodeName)
    entities.push(hit.nodeName)
  }
  const grouped = new Map<string, string[]>()
  for (const hit of hits) {
    const path = grouped.get(hit.flowTitle)
    if (path === undefined) grouped.set(hit.flowTitle, [hit.flowTitle, hit.nodeName])
    else path.push(hit.nodeName)
  }
  const paths = Array.from(grouped.values())
  const flowCount = flows === undefined ? undefined : paths.length
  const flowGraph = triggeredFlowGraph(flows ?? [], new Set(grouped.keys()))
  const activeNodes = graph === undefined ? undefined : new Set(matchEnterpriseNodeHits(graph, messages ?? []))
  const active = running || (messages?.length ?? 0) > 0 || agentCount > 1
  if (!active) {
    return { phase: 'idle', activeNodes, metrics: [], entities: [], paths: [], flowGraph, flowCount }
  }
  const activeCount = flows === undefined ? '—' : String(entities.length)
  return {
    phase: running ? 'running' : 'settled',
    activeNodes,
    metrics: [
      t('activity.metric.activation', { count: activeCount }),
      t('activity.metric.agents', { count: agentCount }),
    ],
    entities,
    paths,
    flowGraph,
    flowCount,
  }
}

/** 汇总被触发的流程节点与关系，供三维图谱补充带连线的流程子图。 */
function triggeredFlowGraph(flows: readonly OntologyFlow[], titles: ReadonlySet<string>): {
  readonly nodes: readonly string[]
  readonly edges: readonly { readonly source: string; readonly target: string }[]
} {
  if (titles.size === 0) return { nodes: [], edges: [] }
  const nodes: string[] = []
  const seenNodes = new Set<string>()
  const edges: { source: string; target: string }[] = []
  const seenEdges = new Set<string>()
  for (const flow of flows) {
    if (!titles.has(flow.title)) continue
    const names = new Map(flow.nodes.map(node => [node.id, node.name] as const))
    for (const node of flow.nodes) {
      if (seenNodes.has(node.name)) continue
      seenNodes.add(node.name)
      nodes.push(node.name)
    }
    for (const edge of flow.edges) {
      const source = names.get(edge.source)
      const target = names.get(edge.target)
      if (source === undefined || target === undefined || source === target) continue
      const key = `${source}\u0001${target}`
      if (seenEdges.has(key)) continue
      seenEdges.add(key)
      edges.push({ source, target })
    }
  }
  return { nodes, edges }
}
