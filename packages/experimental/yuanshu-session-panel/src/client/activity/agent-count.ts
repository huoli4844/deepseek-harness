/** 统计当前轮次实际调用的智能体数量：主智能体固定 1 个，每次创建子智能体累加。 */
import type { ActivityTrajectorySnapshot } from './model.ts'

/** 创建子智能体的工具名称；调用这些工具时智能体数量累加。 */
const SUBAGENT_TOOLS = new Set(['subagent', 'subagent_fork', 'spawn_teammate'])

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

function nameOf(record: Readonly<Record<string, unknown>>): string {
  if (typeof record.name === 'string') return record.name
  return typeof record.tool === 'string' ? record.tool : ''
}

function collectCall(value: unknown, ids: Set<string>, fallback: string): void {
  const call = recordOf(value)
  if (call === undefined) return
  const callId = typeof call.callId === 'string' && call.callId !== '' ? call.callId : fallback
  const nestedCall = recordOf(call.call)
  const name = nameOf(call) || (nestedCall === undefined ? '' : nameOf(nestedCall))
  if (SUBAGENT_TOOLS.has(name)) ids.add(callId)
  const nested = Array.isArray(call.subCalls) ? call.subCalls : []
  for (const [index, child] of nested.entries()) collectCall(child, ids, `${callId}:${String(index)}`)
}

function lastUserIndex(nodes: readonly unknown[]): number {
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = recordOf(nodes[index])
    if (node?.kind === 'user') return index
  }
  return -1
}

/**
 * 统计当前轮次实际调用的智能体数量，主智能体固定为 1 个，每次调用子智能体累加。
 * @param snapshot - 当前会话轨迹快照；缺省时只包含主智能体。
 * @returns 智能体调用数量，至少为 1。
 */
export function countInvokedAgents(snapshot: ActivityTrajectorySnapshot | null | undefined): number {
  const nodes = Array.isArray(snapshot?.eventNodes) ? snapshot.eventNodes : []
  const start = lastUserIndex(nodes)
  const ids = new Set<string>()
  if (start >= 0) {
    for (let index = start; index < nodes.length; index += 1) {
      const node = recordOf(nodes[index])
      if (node === undefined || node.kind !== 'tool-result') continue
      collectCall(node, ids, `node-${String(index)}`)
    }
  }
  const running = Array.isArray(snapshot?.runningCalls) ? snapshot.runningCalls : []
  for (const [index, call] of running.entries()) collectCall(call, ids, `running-${String(index)}`)
  return 1 + ids.size
}
