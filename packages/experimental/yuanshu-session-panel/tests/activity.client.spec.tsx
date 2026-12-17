// @vitest-environment jsdom
/** 验证实际本体流程触发、实际智能体数量统计、订阅生命周期和隔离面板渲染，不调用业务接口。 */
import { runInNewContext } from 'node:vm'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { countInvokedAgents } from '../src/client/activity/agent-count.ts'
import type { ActivityTrajectorySelector } from '../src/client/activity/model.ts'
import { activityViewModel } from '../src/client/activity/viewmodel.ts'
import { useActivity } from '../src/client/activity/use-activity.ts'
import { loadEnterpriseGraph } from '../src/client/ontology/source.ts'
import { defaultSeed } from '../src/client/ontology/viewmodel.ts'
import { parseOntologyFlows } from '../src/client/ontology-flow/source.ts'
import type { MentionMessage } from '../src/client/ontology-flow/mentions.ts'
import { activityScript, observePanelActivity, observePanelSopOpen } from '../src/client/reference/activity.ts'

const flows = parseOntologyFlows({
  flows: [{
    title: '采购业务链路 - 主流程',
    nodes: [
      { id: '0', name: '请购管理', x: 0, y: 0 },
      { id: '1', name: '采购订单', x: 1, y: 0 },
      { id: '2', name: '付款申请', x: 2, y: 0 },
    ],
    relations: [{ source: '1', target: '2', displayName: '生成付款申请' }],
  }],
})
const messages: readonly MentionMessage[] = [
  { key: 'm1', seq: 1, role: 'user', turnStart: true, text: '采购订单怎么生成付款申请' },
]

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('本体激活数量与流程信息来自实际触发的决策流程，智能体调用默认包含主智能体', async () => {
  const graph = await loadEnterpriseGraph()
  const start = activityViewModel(true, graph, flows, messages)
  const end = activityViewModel(false, graph, flows, messages, 3)
  expect(start.phase).toBe('running')
  expect(start.metrics).toEqual(['本体激活 2 个', '智能体调用 1 个'])
  expect(end.phase).toBe('settled')
  expect(end.metrics).toEqual(['本体激活 2 个', '智能体调用 3 个'])
  expect(end.entities).toEqual(['采购订单', '付款申请'])
  expect(end.paths).toEqual([['采购业务链路 - 主流程', '采购订单', '付款申请']])
  expect(end.flowGraph.nodes).toEqual(['请购管理', '采购订单', '付款申请'])
  expect(end.flowGraph.edges).toEqual([{ source: '采购订单', target: '付款申请' }])
  expect(end.flowCount).toBe(1)
  expect(activityViewModel(true, graph).metrics[0]).toBe('本体激活 — 个')
  expect(activityViewModel(true, graph, flows, []).metrics[0]).toBe('本体激活 0 个')
  expect(activityViewModel(true, graph, flows, []).flowCount).toBe(0)
  expect(activityViewModel(true, graph).flowCount).toBeUndefined()
  const restored = activityViewModel(false, graph, flows, messages, 2)
  expect(restored.phase).toBe('settled')
  expect(restored.metrics).toEqual(['本体激活 2 个', '智能体调用 2 个'])
  expect(restored.entities).toEqual(['采购订单', '付款申请'])
  expect(restored.paths).toEqual([['采购业务链路 - 主流程', '采购订单', '付款申请']])
  expect(restored.flowGraph.edges).toEqual([{ source: '采购订单', target: '付款申请' }])
  expect(activityViewModel(false, graph, flows, []).phase).toBe('idle')
  const duplicate = parseOntologyFlows({
    flows: [
      { title: '采购业务链路 - 主流程', nodes: [{ id: '0', name: '采购订单', x: 0, y: 0 }], relations: [] },
      { title: '财务业务链路 - 主流程', nodes: [{ id: '0', name: '采购订单', x: 0, y: 0 }], relations: [] },
    ],
  })
  const deduped = activityViewModel(true, undefined, duplicate, messages)
  expect(deduped.entities).toEqual(['采购订单'])
  expect(deduped.metrics[0]).toBe('本体激活 1 个')
  expect(deduped.paths).toHaveLength(2)
  expect(deduped.flowCount).toBe(2)
  const label = graph.nodes[defaultSeed(graph)]?.label ?? 'C3 制造过程'
  const graphHit = activityViewModel(true, graph, flows, [
    { key: 'm2', seq: 2, role: 'user', text: `查看 ${label} 相关记录` },
  ])
  expect(graphHit.activeNodes?.size).toBeGreaterThan(0)
})

it('按当前轮次真实轨迹统计智能体数量，忽略上一轮与不创建子智能体的工具', () => {
  expect(countInvokedAgents(undefined)).toBe(1)
  expect(countInvokedAgents({ eventNodes: [{ kind: 'user', content: [] }], runningCalls: [] })).toBe(1)
  const nodes = [
    { kind: 'tool-result', callId: 'old', name: 'subagent' },
    { kind: 'user', content: [] },
    { kind: 'tool-result', callId: 'a', name: 'subagent' },
    { kind: 'tool-result', callId: 'b', name: 'subagent_fork' },
    { kind: 'tool-result', callId: 'c', name: 'send_message' },
    { kind: 'tool-result', callId: 'd', name: 'run_code', subCalls: [
      { phase: 'start', callId: 'e', name: 'subagent', subCalls: [] },
      { phase: 'start', callId: 'f', name: 'read', subCalls: [] },
    ] },
  ]
  const runningCalls = [
    { callId: 'g', name: 'subagent_fork', subCalls: [] },
    { callId: 'b', name: 'subagent_fork', subCalls: [] },
    { callId: 'h', name: 'bash', subCalls: [] },
  ]
  expect(countInvokedAgents({ eventNodes: nodes, runningCalls })).toBe(5)
})

it('智能体调用数量随实际子智能体调用实时累加', () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ flows: [] }) })))
  let snapshot: { eventNodes: readonly unknown[]; runningCalls: readonly unknown[] } = {
    eventNodes: [{ kind: 'user', content: [] }], runningCalls: [],
  }
  const useTrajectory: ActivityTrajectorySelector = selector => selector(snapshot)
  function Consumer({ running }: { readonly running: boolean }) {
    const activity = useActivity(running, undefined, useTrajectory)
    return <p>{activity.phase} {activity.metrics[1]}</p>
  }
  const view = render(<Consumer running={false} />)
  expect(view.container.textContent).toContain('idle')
  view.rerender(<Consumer running />)
  expect(view.container.textContent).toContain('running 智能体调用 1 个')
  snapshot = {
    eventNodes: [
      { kind: 'user', content: [] },
      { kind: 'tool-result', callId: 'a', name: 'subagent' },
    ],
    runningCalls: [{ callId: 'b', name: 'subagent_fork', subCalls: [] }],
  }
  view.rerender(<Consumer running />)
  expect(view.container.textContent).toContain('running 智能体调用 3 个')
  view.rerender(<Consumer running={false} />)
  expect(view.container.textContent).toContain('settled 智能体调用 3 个')
})

it('隔离面板更新流程数量、激活数量、命中节点和触发路径，并清除模拟高亮', () => {
  const preview = document.implementation.createHTMLDocument()
  preview.body.innerHTML = '<div id="ontoCount"></div><div id="ontoFlowCount">— 流程</div>'
    + '<div id="ontoFlowLeg">根过程 → — 流程</div><div><div id="ontoHits"></div>'
    + '<div id="entList"></div><div id="pathList"></div></div>'
  const parent = { postMessage: vi.fn() }
  const highlight = vi.fn()
  const events = new EventTarget()
  runInNewContext(activityScript, { document: preview, parent, window: events, NEB: { highlight } })
  const send = (data: object, source: object) => {
    const event = new Event('message')
    Object.assign(event, { source, data: { type: 'yuanshu-panel-activity', ...data } })
    events.dispatchEvent(event)
  }
  send(activityViewModel(false, undefined), parent)
  expect(preview.body.textContent).toContain('等待检索')
  expect(preview.body.textContent).toContain('— 流程')
  send({ ...activityViewModel(true, undefined, flows, messages, 2), flowCount: 1 }, {})
  expect(preview.body.textContent).toContain('等待检索')
  send({ ...activityViewModel(true, undefined, flows, messages, 2), flowCount: 1 }, parent)
  expect(preview.body.textContent).toContain('运行中')
  expect(preview.body.textContent).toContain('1 流程')
  expect(preview.body.textContent).toContain('根过程 → 1 流程')
  expect(preview.body.textContent).toContain('本体激活 2 个')
  expect(preview.body.textContent).toContain('智能体调用 2 个')
  expect(preview.body.textContent).toContain('采购订单')
  expect(preview.body.textContent).toContain('付款申请')
  expect(preview.body.textContent).toContain('SOP · 采购业务链路 - 主流程 → 采购订单 → 付款申请')
  const entityOptions = Array.from(preview.querySelector('.ent-select')?.querySelectorAll('option') ?? [])
    .map(option => option.textContent)
  expect(entityOptions).toEqual(['已激活本体节点（2 个）', '采购订单', '付款申请'])
  const pathOptions = Array.from(preview.querySelector('.path-select')?.querySelectorAll('option') ?? [])
    .map(option => option.textContent)
  expect(pathOptions).toEqual(['已触发 SOP 流程（1 条）', 'SOP · 采购业务链路 - 主流程 → 采购订单 → 付款申请'])
  const pathSelect = preview.querySelector('.path-select') as HTMLSelectElement
  pathSelect.value = '0'
  pathSelect.dispatchEvent(new Event('change'))
  expect(parent.postMessage).toHaveBeenLastCalledWith({
    type: 'yuanshu-panel-sop-open', flowTitle: '采购业务链路 - 主流程', nodeName: '采购订单',
  }, '*')
  expect(highlight).toHaveBeenLastCalledWith([])
})

it('接收隔离面板的 SOP 选择并校验来源与字段', () => {
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const open = vi.fn()
  const release = observePanelSopOpen(frame, open)
  try {
    const send = (data: unknown, source = frame.contentWindow) => {
      window.dispatchEvent(new MessageEvent('message', { source, data }))
    }
    send({ type: 'yuanshu-panel-sop-open', flowTitle: '采购业务链路 - 主流程', nodeName: '采购订单' }, window)
    send({ type: 'yuanshu-panel-sop-open', flowTitle: '', nodeName: '采购订单' })
    send({ type: 'yuanshu-panel-sop-open', flowTitle: '采购业务链路 - 主流程', nodeName: 1 })
    expect(open).not.toHaveBeenCalled()
    send({ type: 'yuanshu-panel-sop-open', flowTitle: '采购业务链路 - 主流程', nodeName: '采购订单' })
    expect(open).toHaveBeenCalledWith('采购业务链路 - 主流程', '采购订单')
  } finally {
    release()
    frame.remove()
  }
})

it('本体检索关闭时不下发本体激活数量，智能体调用与流程仍保留', () => {
  const activity = activityViewModel(false, undefined, flows, messages, 2)
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const pushed: Array<{ readonly type?: unknown; readonly metrics?: readonly string[] }> = []
  const postMessage = vi.fn((message: { readonly type?: unknown; readonly metrics?: readonly string[] }) => { pushed.push(message) })
  Object.defineProperty(frame, 'contentWindow', { value: { postMessage }, configurable: true })
  try {
    const releaseOn = observePanelActivity(frame, activity, true)
    expect(pushed.at(-1)?.metrics).toContain('本体激活 2 个')
    expect(pushed.at(-1)).toMatchObject({ entities: ['采购订单', '付款申请'], flowCount: 1 })
    releaseOn()
    const releaseOff = observePanelActivity(frame, activity, false)
    expect(postMessage).toHaveBeenLastCalledWith(expect.objectContaining({
      type: 'yuanshu-panel-activity', metrics: ['智能体调用 2 个'],
    }), '*')
    frame.dispatchEvent(new Event('load'))
    expect(pushed).toHaveLength(3)
    releaseOff()
    frame.dispatchEvent(new Event('load'))
    expect(pushed).toHaveLength(3)
  } finally {
    frame.remove()
  }
})
