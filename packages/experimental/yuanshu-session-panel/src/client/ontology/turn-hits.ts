/** 对话文本命中本体节点：从当前轮次文本匹配业务流程图节点与企业本体图谱节点；纯函数，不访问 React 或网络。 */
import type { OntologyFlow } from '../ontology-flow/model.ts'
import type { MentionMessage } from '../ontology-flow/mentions.ts'
import type { EnterpriseGraph } from './model.ts'

/** 命中到某份业务流程中的节点。 */
export interface FlowNodeHit {
  readonly flowTitle: string
  readonly nodeId: string
  readonly nodeName: string
}

function compact(value: string): string {
  return value.toLocaleLowerCase().replace(/\s+/gu, '')
}

/**
 * 在给定本体流程中匹配当前轮次文本命中的全部节点。
 * @param flows - 已加载的业务流程图。
 * @param messages - 当前轮次对话文本。
 * @returns 命中的流程节点，按流程图与节点顺序排列。
 */
export function matchFlowNodeHits(
  flows: readonly OntologyFlow[], messages: readonly MentionMessage[],
): readonly FlowNodeHit[] {
  if (flows.length === 0 || messages.length === 0) return []
  const texts = messages.map(message => compact(message.text)).filter(text => text !== '')
  if (texts.length === 0) return []
  const hits: FlowNodeHit[] = []
  for (const flow of flows) {
    for (const node of flow.nodes) {
      const name = compact(node.name)
      if (name.length < 2) continue
      if (!texts.some(text => text.includes(name))) continue
      hits.push({ flowTitle: flow.title, nodeId: node.id, nodeName: node.name })
    }
  }
  return hits
}

/**
 * 在当前轮次文本中匹配企业本体图谱节点；忽略过短泛化名称，并让更长的完整节点名优先命中。
 * @param graph - 企业本体图谱。
 * @param messages - 当前轮次对话文本。
 * @returns 命中的图谱节点数组下标，按编号升序排列。
 */
export function matchEnterpriseNodeHits(
  graph: EnterpriseGraph, messages: readonly MentionMessage[],
): readonly number[] {
  if (messages.length === 0) return []
  const idsByLabel = new Map<string, number[]>()
  for (const [id, node] of graph.nodes.entries()) {
    const label = compact(node.label)
    if (label.length < 3) continue
    const ids = idsByLabel.get(label)
    if (ids === undefined) idsByLabel.set(label, [id])
    else ids.push(id)
  }
  const labels = Array.from(idsByLabel.keys()).sort((left, right) => right.length - left.length)
  const hits = new Set<number>()
  for (const message of messages) {
    const text = compact(message.text)
    if (text === '') continue
    const covered = new Uint8Array(text.length)
    for (const label of labels) {
      let from = 0
      while (from <= text.length - label.length) {
        const index = text.indexOf(label, from)
        if (index < 0) break
        let overlap = false
        for (let cursor = index; cursor < index + label.length; cursor += 1) {
          if (covered[cursor] === 1) {
            overlap = true
            break
          }
        }
        if (!overlap) {
          for (let cursor = index; cursor < index + label.length; cursor += 1) covered[cursor] = 1
          for (const id of idsByLabel.get(label) ?? []) hits.add(id)
        }
        from = index + label.length
      }
    }
  }
  return [...hits].sort((left, right) => left - right)
}
