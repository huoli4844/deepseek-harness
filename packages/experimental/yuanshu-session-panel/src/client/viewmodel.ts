/** 会话状态到面板的纯投影；校验可选投影，不发请求、不修改会话。 */
import type { SessionListState, SessionSnapshot } from '@deepseek-ai/dsh-api-session-controller/client'
import type { AgentNode, PanelTask, PanelViewModel } from './model.ts'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 从宿主任务投影中筛选定义完整的任务。 */
export function readTasks(value: unknown): readonly PanelTask[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is PanelTask => record(item) && typeof item.content === 'string'
    && ['pending', 'in_progress', 'completed'].includes(String(item.status)))
}

function modelLabel(value: unknown): string {
  if (!record(value)) return '— — —'
  const selected = value.next ?? value.lastUsed
  if (!record(selected)) return '— — —'
  return typeof selected.model === 'string' ? selected.model : '— — —'
}

function pressure(value: unknown): PanelViewModel['pressure'] {
  if (!record(value)) return null
  const used = value.projectedTokens ?? value.pressureTokens
  if (typeof used !== 'number' || typeof value.contextWindow !== 'number'
    || !Number.isFinite(used) || !Number.isFinite(value.contextWindow) || value.contextWindow <= 0) return null
  return { used, total: value.contextWindow }
}

/** 只连接宿主明确标记的子智能体，不把普通分叉对话当成协作关系。 */
export function agentFamily(session: SessionSnapshot, list: SessionListState): readonly AgentNode[] {
  const root = list.byId[session.sessionId]
  const nodes: AgentNode[] = [{ id: session.sessionId, title: root?.displayTitle ?? '当前会话', running: session.running }]
  const seen = new Set([session.sessionId])
  const rows = Object.values(list.byId)
  for (let i = 0; i < nodes.length; i++) {
    const parent = nodes[i]
    if (!parent) continue
    for (const row of rows) {
      if (row.origin !== 'subagent' || row.parentId !== parent.id || seen.has(row.id)) continue
      seen.add(row.id)
      nodes.push({ id: row.id, parentId: parent.id, title: row.displayTitle, running: row.running })
    }
  }
  return nodes
}

/** 合并当前会话生命周期和已有投影；空值保留明确空态。 */
export function panelViewModel(session: SessionSnapshot, list: SessionListState,
  todos: unknown, model: unknown, context: unknown): PanelViewModel {
  const row = list.byId[session.sessionId]
  let status = '待命'
  if (session.openState === 'loading' || session.openState === 'cold') status = '加载中'
  else if (session.openState === 'error') status = '加载失败'
  else if (session.running || session.awaitingFirstTurn) status = '运行中'
  else if (session.lastAgentError) status = '执行异常'
  return {
    title: row?.displayTitle ?? '当前会话', status, running: session.running || session.awaitingFirstTurn,
    error: session.openError?.message ?? session.lastAgentError,
    model: modelLabel(model), cwd: row?.cwd ?? '— — —', sessionId: session.sessionId,
    agents: agentFamily(session, list), tasks: readTasks(todos),
    queued: session.pendingSubmissions.map(item => item.text), pressure: pressure(context),
  }
}
