/** 对话文本中的本体节点提及检测：从消息文本匹配流程节点并产出跳转目标；不访问 React 或网络。 */
import type { OntologyFlow } from './model.ts'
import { ONTOLOGY_NODE_FOCUS_KIND, type OntologyNodeFocus } from './focus.ts'

/** 参与节点匹配的一段对话文本。 */
export interface MentionMessage {
  readonly key: string
  readonly seq: number
  readonly role: 'user' | 'assistant'
  readonly text: string
  /** 是否开启新一轮对话；用户主动提问为 true，轨道补充消息为 false。 */
  readonly turnStart?: boolean
}

/**
 * 截取当前一轮对话的文本：从最近一条用户主动消息开始，包含后续助手输出。
 * @param messages - 当前对话中的用户与助手文本，按顺序排列。
 * @returns 当前轮次的消息；没有用户消息时返回空数组。
 */
export function currentTurnMessages(messages: readonly MentionMessage[]): readonly MentionMessage[] {
  let start = -1
  for (const [index, message] of messages.entries()) {
    if (message.role === 'user' && message.turnStart !== false) start = index
  }
  return start < 0 ? [] : messages.slice(start)
}

/** 检测到的本体节点提及及其目标流程。 */
export interface OntologyMention {
  readonly focus: OntologyNodeFocus
  readonly signature: string
  readonly seq: number
}

interface Occurrence {
  readonly flowIndex: number
  readonly flowTitle: string
  readonly nodeId: string
  readonly nodeName: string
  readonly messageIndex: number
  readonly charIndex: number
  readonly messageKey: string
  readonly seq: number
  readonly flowHits: number
}

/**
 * 截取自上次已读位置之后、从最近一条用户消息开始的对话文本；没有新用户消息时保留新到的助手文本。
 * @param messages - 当前对话中的用户与助手文本，按顺序排列。
 * @param baselineSeq - 挂载时已有的最新序号，早于等于它的历史消息不参与触发。
 * @returns 当前应检测的消息序列。
 */
export function latestExchange(messages: readonly MentionMessage[], baselineSeq: number): readonly MentionMessage[] {
  const fresh = messages.filter(message => message.seq > baselineSeq && message.text.trim() !== '')
  const lastUser = fresh.findLastIndex(message => message.role === 'user')
  return lastUser < 0 ? fresh : fresh.slice(lastUser)
}

function countFlowHits(flow: OntologyFlow, messages: readonly MentionMessage[]): number {
  let hits = 0
  for (const message of messages) {
    for (const node of flow.nodes) {
      if (node.name.length > 0 && message.text.includes(node.name)) hits += 1
    }
  }
  return hits
}

function collectOccurrences(
  flows: readonly OntologyFlow[], messages: readonly MentionMessage[],
): readonly Occurrence[] {
  const occurrences: Occurrence[] = []
  const hits = flows.map(flow => countFlowHits(flow, messages))
  for (const [flowIndex, flow] of flows.entries()) {
    for (const [messageIndex, message] of messages.entries()) {
      for (const node of flow.nodes) {
        if (node.name.length < 2) continue
        let from = 0
        while (from <= message.text.length) {
          const charIndex = message.text.indexOf(node.name, from)
          if (charIndex < 0) break
          occurrences.push({
            flowIndex, flowTitle: flow.title, nodeId: node.id, nodeName: node.name,
            messageIndex, charIndex, messageKey: message.key, seq: message.seq,
            flowHits: hits[flowIndex] ?? 0,
          })
          from = charIndex + node.name.length
        }
      }
    }
  }
  return occurrences
}

function isLater(candidate: Occurrence, current: Occurrence): boolean {
  if (candidate.messageIndex !== current.messageIndex) return candidate.messageIndex > current.messageIndex
  if (candidate.charIndex !== current.charIndex) return candidate.charIndex > current.charIndex
  if (candidate.flowHits !== current.flowHits) return candidate.flowHits > current.flowHits
  return candidate.flowIndex < current.flowIndex
}

/**
 * 找出当前对话里最后提到的本体节点，并映射到所在流程与节点编号。
 * @param flows - 已加载的本体流程。
 * @param messages - 当前检测范围内的消息。
 * @returns 命中的流程节点；没有匹配时返回 null。
 */
export function findOntologyMention(
  flows: readonly OntologyFlow[], messages: readonly MentionMessage[],
): OntologyMention | null {
  if (messages.length === 0) return null
  const occurrences = collectOccurrences(flows, messages)
  if (occurrences.length === 0) return null
  let chosen = occurrences[0]
  if (chosen === undefined) return null
  for (const candidate of occurrences) {
    if (isLater(candidate, chosen)) chosen = candidate
  }
  return {
    focus: {
      kind: ONTOLOGY_NODE_FOCUS_KIND,
      flowTitle: chosen.flowTitle,
      nodeId: chosen.nodeId,
      nodeName: chosen.nodeName,
    },
    signature: `${chosen.messageKey}:${chosen.flowTitle}:${chosen.nodeId}`,
    seq: chosen.seq,
  }
}

/**
 * 在已加载的流程中定位聚焦请求指定的节点，优先使用流程标题，其次回退到节点编号或名称。
 * @param flows - 已加载的本体流程。
 * @param focus - 聚焦请求携带的流程与节点字段。
 * @returns 匹配到的流程与节点；找不到时返回 null。
 */
export function resolveOntologyFocus(
  flows: readonly OntologyFlow[], focus: OntologyNodeFocus,
): { readonly flow: OntologyFlow; readonly node: OntologyFlow['nodes'][number] } | null {
  const exactFlow = flows.find(flow => flow.title === focus.flowTitle)
  if (exactFlow !== undefined) {
    const exactNode = exactFlow.nodes.find(node => node.id === focus.nodeId)
      ?? exactFlow.nodes.find(node => node.name === focus.nodeName)
    if (exactNode !== undefined) return { flow: exactFlow, node: exactNode }
  }
  for (const flow of flows) {
    const node = flow.nodes.find(item => item.id === focus.nodeId && item.name === focus.nodeName)
      ?? flow.nodes.find(item => item.name === focus.nodeName)
    if (node !== undefined) return { flow, node }
  }
  return null
}
