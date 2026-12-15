/** 真实状态的纯投影测试：不连接后台，不把普通分叉误作子智能体。 */
import { expect, it } from 'vitest'
import { parseChartSpec } from '@deepseek-ai/dsh-yuanshu-doclib/src/client/charts/model.ts'
import { agentFamily, panelViewModel, readTasks } from '../src/client/viewmodel.ts'
import { agentNetwork } from '../src/client/network.ts'
import { sessionId, childId, session, catalog } from './fixture.client.ts'

it('缺少模型、上下文和任务时保留空态，不编造运行信息', () => {
  const value = panelViewModel(session, catalog, undefined, undefined, undefined)
  expect(value.model).toBe('— — —')
  expect(value.pressure).toBeNull()
  expect(value.tasks).toEqual([])
  expect(value.status).toBe('待命')
  expect(value.title).toBe('核对采购订单')
})
it('运行状态、模型选择、任务和上下文从当前会话独立读取', () => {
  const value = panelViewModel({ ...session, running: true }, catalog,
    [{ content: '核对字段', status: 'in_progress' }, { content: '错误任务', status: 'unknown' }],
    { next: { model: '当前模型' }, lastUsed: { model: '旧模型' } }, { pressureTokens: 200, contextWindow: 1000 })
  expect(value.status).toBe('运行中')
  expect(value.model).toBe('当前模型')
  expect(value.tasks).toHaveLength(1)
  expect(value.pressure).toEqual({ used: 200, total: 1000 })
  expect(readTasks({ todos: [] })).toEqual([])
})
it('只有明确的子智能体建立关系，生成图表符合共享图表契约', () => {
  const row = catalog.byId[sessionId]!
  const ordinary = { ...row, id: childId, parentId: sessionId, origin: 'fork' as const }
  expect(agentFamily(session, { ...catalog, byId: { ...catalog.byId, [childId]: ordinary } })).toHaveLength(1)
  const family = agentFamily(session, { ...catalog, byId: { ...catalog.byId,
    [childId]: { ...ordinary, origin: 'subagent', displayTitle: '审核助手' } } })
  expect(family).toHaveLength(2)
  const graph = parseChartSpec(agentNetwork(family))
  expect(graph.kind).toBe('agent-network')
  if (graph.kind === 'agent-network') expect(graph.edges).toHaveLength(1)
})
it('会话加载失败优先展示错误，非法上下文容量不产生百分比', () => {
  const value = panelViewModel({ ...session, openState: 'error', lastAgentError: '会话连接失败' }, catalog,
    [], null, { pressureTokens: 20, contextWindow: 0 })
  expect(value.status).toBe('加载失败')
  expect(value.error).toBe('会话连接失败')
  expect(value.pressure).toBeNull()
})
