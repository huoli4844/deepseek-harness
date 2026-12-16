// @vitest-environment jsdom
/** 验证实时分析页：空白起步、新增异常、逐跳取数成图、节点保留、人工确认与停止。 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { analysisSnapshot } from './fixtures/analysis-snapshot.ts'

const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
const read = (file: string): string => readFileSync(resolve(root, file), 'utf8')
const page = read('index.html')
const scripts = ['brain-operating-data.js', 'brain-operating-ui.js', 'brain-analysis-model.js', 'brain-owl-data.js', 'brain-schedule-content.js', 'brain-schedule-view.js', 'brain-dispatch-sim.js', 'brain-analysis-conversation.js', 'brain-analysis-view.js', 'brain-analysis.js']
const payloads = new Map(analysisSnapshot.items.map(item => [item.domain, item.payload] as const))

/** 只取内页主体并装载本页所需脚本，避免执行调度画布的完整运行时代码。 */
function mount(): void {
  const bodyStart = page.indexOf('>', page.indexOf('<body')) + 1
  document.body.innerHTML = page.slice(bodyStart, page.indexOf('<script>', bodyStart))
  for (const file of scripts) window.eval(read(file))
}

function shell(): HTMLElement {
  return document.querySelector('[data-an-shell]') as HTMLElement
}

function click(selector: string): void {
  const target = shell().querySelector(selector) as HTMLButtonElement | null
  if (!target) throw new Error('未找到按钮 ' + selector)
  target.click()
}

function nodeCount(): number {
  return shell().querySelectorAll('[data-ag-node]').length
}

function status(): string | null {
  return shell().querySelector('.ag-page')?.getAttribute('data-ag-status') ?? null
}

/** 把 fetch 的 Promise 链走完，不推进假时钟。 */
async function flush(): Promise<void> {
  for (let i = 0; i < 8; i += 1) await Promise.resolve()
}

/** 只读场景接口按域名返回夹具；域名缺失返回 404。 */
function stubFetch(): ReturnType<typeof vi.fn> {
  const mock = vi.fn((url: unknown) => {
    const match = /scenarios\/([a-z-]+)$/u.exec(String(url))
    const domain = match?.[1] ?? ''
    const payload = payloads.get(domain)
    if (!payload) return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({}) })
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({
        dataset_code: 'hangyu-manufacturing-prototype', dataset_version: 1, data_kind: 'simulation',
        as_of_at: '2026-12-07T03:59:38+08:00', payload,
      }),
    })
  })
  vi.stubGlobal('fetch', mock)
  return mock
}

/** 推进假时钟并持续冲微任务，让异步取数链走完。 */
async function pump(rounds = 420): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    vi.advanceTimersByTime(60)
    await flush()
  }
}

/** 打开新增异常表单并选择场景里的停机事件。 */
async function openAndPick(): Promise<void> {
  stubFetch()
  click('[data-ag-add]')
  await flush()
  click('[data-ag-suggest="EV-03"]')
  click('[data-ag-submit]')
}

beforeEach(() => {
  vi.useFakeTimers()
  document.body.innerHTML = ''
  sessionStorage.clear()
  mount()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

describe('实时分析页', () => {
  it('进入页签默认展示企业本体流程与过程树，不出现 OWL-S 字样', () => {
    expect(shell().querySelectorAll('[data-ag-biz-node]')).toHaveLength(8)
    expect(shell().querySelectorAll('[data-ag-flow-view]')).toHaveLength(0)
    expect(shell().querySelectorAll('.ag-flow-modes button')).toHaveLength(2)
    expect(shell().querySelector('[data-ag-flow-mode="ontology"]')?.getAttribute('aria-selected')).toBe('true')
    expect(shell().querySelectorAll('[data-ag-source]')).toHaveLength(0)
    expect(shell().querySelectorAll('.ag-owl-group')).toHaveLength(3)
    expect(shell().querySelectorAll('[data-ag-owl-process]')).toHaveLength(16)
    expect(shell().querySelectorAll('.hs-unit-stage')).toHaveLength(0)
    expect(shell().querySelector('[data-ag-stream-panel]')?.textContent).toContain('事件流')
    expect(shell().querySelector('[data-ag-chat-form]')).toBeFalsy()
    expect(nodeCount()).toBe(0)
    expect(shell().innerHTML).toContain('制造过程')
    expect(shell().innerHTML).not.toContain('OWL-S')
    expect(status()).toBe('done')
  })

  it('流程类型可在企业本体与实时分析之间切换', () => {
    click('[data-ag-flow-mode="realtime"]')
    expect(shell().querySelector('[data-ag-flow-mode="realtime"]')?.getAttribute('aria-selected')).toBe('true')
    expect(shell().querySelectorAll('.ag-owl-group')).toHaveLength(0)
    expect(shell().innerHTML).toContain('实时对话分析')
    expect(shell().querySelectorAll('[data-ag-source]')).toHaveLength(3)
    click('[data-ag-source="conversation"]')
    expect(shell().innerHTML).toContain('等待对话')
    expect(shell().innerHTML).not.toContain('通用异常分析流程')
    click('[data-ag-flow-mode="ontology"]')
    expect(shell().querySelectorAll('[data-ag-owl-process]')).toHaveLength(16)
    expect(shell().querySelectorAll('[data-ag-biz-node]')).toHaveLength(8)
    expect(shell().querySelector('[data-ag-flow-mode="ontology"]')?.getAttribute('aria-selected')).toBe('true')
  })

  it('实时对话轨迹直接生成对话分析画布', () => {
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-trajectory', items: [
      { id: 'u1', kind: 'input', title: '用户消息', subtitle: '分析 EQ-BODY-01 停机', meta: '本轮输入', status: 'done', parentId: null },
      { id: 'a1', kind: 'conclusion', title: '助手结论', subtitle: '识别为设备停机并影响 2 张工单', meta: '第 1 轮', status: 'done', parentId: 'u1' },
      { id: 't1', kind: 'tool', title: 'equipment.read', subtitle: '查询设备台账', meta: '完成', status: 'done', parentId: 'u1', parentIds: ['u1'] },
    ] } }))
    click('[data-ag-flow-mode="realtime"]')
    click('[data-ag-source="conversation"]')
    expect(shell().querySelector('[data-ag-source="conversation"]')?.getAttribute('aria-selected')).toBe('true')
    expect(shell().querySelector('[data-ag-source="conversation"]')?.textContent).toContain('3')
    expect(shell().querySelectorAll('[data-ag-node]')).toHaveLength(3)
    expect(shell().querySelectorAll('.ag-edge').length).toBeGreaterThan(0)
    expect(shell().innerHTML).toContain('分析 EQ-BODY-01 停机')
    expect(shell().innerHTML).toContain('助手结论')
  })

  it('点击 OWL-S 过程树切换为该过程的解析流程，节点与连线仍可交互', () => {
    click('[data-ag-owl-process="SZHF-S4"]')
    expect(shell().querySelectorAll('[data-ag-biz-node]')).toHaveLength(7)
    expect(shell().querySelectorAll('.ag-biz-edge')).toHaveLength(8)
    expect(shell().querySelector('[data-ag-owl-process="SZHF-S4"]')?.classList.contains('is-active')).toBe(true)
    expect(shell().innerHTML).toContain('检验过程')
    click('[data-ag-owl-process="MP-M1"]')
    expect(shell().querySelectorAll('[data-ag-biz-node]')).toHaveLength(12)
    expect(shell().innerHTML).toContain('业务计划过程')
  })

  it('OWL-S 过程树的分组可以展开和收起', () => {
    expect(shell().querySelector('[data-ag-owl-group="MP"]')?.getAttribute('aria-expanded')).toBe('true')
    click('[data-ag-owl-group="MP"]')
    expect(shell().querySelector('[data-ag-owl-group="MP"]')?.getAttribute('aria-expanded')).toBe('false')
    expect(shell().querySelectorAll('.ag-owl-group')[0]?.classList.contains('is-collapsed')).toBe(true)
    click('[data-ag-owl-group="MP"]')
    expect(shell().querySelector('[data-ag-owl-group="MP"]')?.getAttribute('aria-expanded')).toBe('true')
  })

  it('OWL-S 流程节点可以拖动，连线跟随节点更新', () => {
    click('[data-ag-owl-process="SZHF-S4"]')
    const card = shell().querySelector('[data-ag-biz-node="o3"]') as HTMLElement
    expect(card).toBeTruthy()
    const beforeLeft = Number.parseFloat(card.style.left)
    const before = Array.from(shell().querySelectorAll('.ag-biz-edge')).map(path => path.getAttribute('d'))
    card.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100, button: 0 }))
    card.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 180, clientY: 140 }))
    card.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 180, clientY: 140 }))
    const moved = shell().querySelector('[data-ag-biz-node="o3"]') as HTMLElement
    expect(Number.parseFloat(moved.style.left)).toBeGreaterThan(beforeLeft)
    const after = Array.from(shell().querySelectorAll('.ag-biz-edge')).map(path => path.getAttribute('d'))
    expect(after).not.toEqual(before)
  })

  it('切换到实时分析后未新增异常时显示通用的异常分析流程', () => {
    click('[data-ag-flow-mode="realtime"]')
    click('[data-ag-source="anomaly"]')
    expect(shell().querySelector('[data-ag-source="anomaly"]')?.getAttribute('aria-selected')).toBe('true')
    expect(shell().innerHTML).toContain('新增异常')
    expect(shell().innerHTML).toContain('通用异常分析流程')
    for (const source of ['知识库', '本体信息', '业务数据库', '实时信息']) {
      expect(shell().querySelector('.ag-bp-flow')?.textContent).toContain(source)
    }
    expect(shell().querySelector('.ag-bp-flow')?.textContent).toContain('生成处置建议')
    expect(shell().querySelector('.ag-bp-loop')?.textContent).toContain('继续轮询取数')
    expect(shell().querySelector('.ag-bp-flow')?.textContent).toContain('持续轮询')
    expect(shell().querySelectorAll('.ag-bp-foot button')).toHaveLength(0)
    expect(nodeCount()).toBe(0)
    expect(shell().querySelectorAll('.ag-biz-node')).toHaveLength(0)
  })

  it('业务处置流程按事件动态生成，节点可点击高亮并显示详情', () => {
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-flow-debug', flow: { flowId: 'f1', anomaly: { object: 'EQ-BODY-01', type: '停机' }, nodes: [], edges: [] } } }))
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-process', events: [
      { flow_id: 'f1', event: 'start', node_id: 's', parent_id: null, title: '异常触发', detail: '设备停机', lane: '感知', status: 'done', requires_confirmation: false, confirmation_prompt: '', options: [] },
      { flow_id: 'f1', event: 'decision', node_id: 'd', parent_id: 's', title: '影响重点订单?', detail: '按金额和交期判断', lane: '决策', status: 'waiting', requires_confirmation: true, confirmation_prompt: '是否继续?', options: ['确认', '驳回'] },
    ] } }))
    expect(shell().querySelectorAll('.ag-biz-node')).toHaveLength(2)
    expect(shell().querySelector('.ag-brain-panel')).toBeTruthy()
    expect(shell().innerHTML).toContain('当前思路')
    expect(Number.parseFloat((shell().querySelector('[data-ag-biz-node="d"]') as HTMLElement).style.left))
      .toBeGreaterThan(Number.parseFloat((shell().querySelector('[data-ag-biz-node="s"]') as HTMLElement).style.left))
    expect(shell().querySelector('.ag-biz-canvas')?.getAttribute('style')).toContain('translate(-433px,-93px)')
    expect(shell().querySelector('.ag-biz-canvas')?.getAttribute('style')).toContain('scale(0.9)')
    expect(shell().innerHTML).toContain('按金额和交期判断')
    expect(shell().querySelector('[data-ag-flow-confirm]')).toBeTruthy()
    const node = shell().querySelector('[data-ag-biz-node="d"]') as HTMLElement
    node.click()
    expect(shell().querySelector('[data-ag-biz-node="d"]')?.className).toContain('is-selected')
    const hovered = shell().querySelector('[data-ag-biz-node="d"]') as HTMLElement
    hovered.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 120, clientY: 100 }))
    expect(shell().querySelector('[data-ag-biz-tip]')?.classList.contains('is-visible')).toBe(true)
    click('[data-ag-flow-choice="确认"]')
    expect(shell().querySelector('[data-ag-flow-confirm]')).toBeFalsy()
  })

  it('人工核对后把选中的那一项原样带回问答，而不是只回一句已确认', () => {
    const postMessage = vi.fn<(message: { type: string; choice: string; prompt: string }) => void>()
    const originalParent = window.parent
    Object.defineProperty(window, 'parent', { configurable: true, value: { postMessage } })
    try {
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-flow-debug', flow: { flowId: 'fq', anomaly: { object: 'EQ-BODY-01' }, nodes: [], edges: [] } } }))
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-process', events: [
        { flow_id: 'fq', event: 'confirmation', node_id: 'c', parent_id: null, title: '批 1 装配归属', detail: '待人工确认',
          lane: '决策', status: 'waiting', requires_confirmation: true, confirmation_prompt: '选一个方案',
          options: ['按方案 A 改派', '按方案 B 等修复', '驳回'] },
      ] } }))
      click('[data-ag-flow-choice="按方案 A 改派"]')
      const sent = postMessage.mock.calls.at(-1)?.[0]
      expect(sent?.type).toBe('yuanshu-hangyu-process-confirm')
      expect(sent?.choice).toBe('按方案 A 改派')
      expect(sent?.prompt).toContain('按方案 A 改派')
      expect(sent?.prompt).toContain('fq')
    } finally {
      Object.defineProperty(window, 'parent', { configurable: true, value: originalParent })
    }
  })

  it('业务处置流程画布可以拖动平移', () => {
    click('[data-ag-flow-mode="realtime"]')
    click('[data-ag-source="business"]')
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-flow-debug', flow: { flowId: 'f2', anomaly: { object: 'EQ-BODY-01', type: '停机' }, nodes: [
      { node_id: 's', parent_id: null, event: 'start', title: '异常触发', detail: '停机', lane: '感知', status: 'done' },
      { node_id: 't', parent_id: 's', event: 'task', title: '采集确认', detail: '设备数据', lane: '分析', status: 'done' },
    ], edges: [] } } }))
    const stage = shell().querySelector('.ag-biz-stage') as HTMLElement
    stage.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 300, clientY: 200, button: 0 }))
    stage.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 200 }))
    stage.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 100, clientY: 200 }))
    expect(shell().querySelector('.ag-biz-canvas')?.getAttribute('style')).toContain('translate(-200px,0px)')
  })

  it('流程未走完时跟住最近更新的环节，走完后自适应全部显示', () => {
    const canvas = (): string => shell().querySelector('.ag-biz-canvas')?.getAttribute('style') ?? ''
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-flow-debug', flow: { flowId: 'f9', anomaly: { object: 'EQ-BODY-01', type: '停机' }, nodes: [], edges: [] } } }))
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-process', events: [
      { flow_id: 'f9', event: 'start', node_id: 's', parent_id: null, title: '异常触发', detail: '停机', lane: '感知', status: 'done' },
      { flow_id: 'f9', event: 'task', node_id: 't', parent_id: 's', title: '采集证据', detail: '设备台账', lane: '证据', status: 'running' },
    ] } }))
    expect(canvas()).toContain('translate(-433px,-93px)')
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-process', events: [
      { flow_id: 'f9', event: 'start', node_id: 's', parent_id: null, title: '异常触发（已复核）', detail: '停机', lane: '感知', status: 'done' },
    ] } }))
    expect(canvas()).toContain('translate(-139px,-93px)')
    // jsdom 默认没有布局尺寸；补一个可见画布尺寸，验证走完后按实际视区自适应。
    const widthDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')
    const heightDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')
    Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, get: () => 1200 })
    Object.defineProperty(Element.prototype, 'clientHeight', { configurable: true, get: () => 600 })
    try {
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-process', events: [
        { flow_id: 'f9', event: 'task', node_id: 't', parent_id: 's', title: '采集证据', detail: '设备台账', lane: '证据', status: 'done' },
        { flow_id: 'f9', event: 'end', node_id: 'e', parent_id: 't', title: '结束：待回执', detail: '待回执', lane: '结论', status: 'waiting' },
      ] } }))
      expect(canvas()).toContain('translate(600px,300px)')
      expect(canvas()).toContain('scale(1.2)')
    } finally {
      if (widthDesc) Object.defineProperty(Element.prototype, 'clientWidth', widthDesc)
      if (heightDesc) Object.defineProperty(Element.prototype, 'clientHeight', heightDesc)
    }
  })

  it('业务处置流程可切换协作视角和流程视角', () => {
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-flow-debug', flow: {
      flowId: 'f3', anomaly: { object: 'WO-002-01', type: '延误' }, nodes: [
        { node_id: 's', parent_id: null, event: 'start', title: '异常触发', detail: '备料延误', lane: '感知', status: 'done' },
        { node_id: 'd', parent_id: 's', event: 'decision', title: '是否解冻?', detail: '接受延误', lane: '决策', status: 'done' },
      ], edges: [],
    } } }))
    click('[data-ag-source="business"]')
    click('[data-ag-flow-view="collab"]')
    expect(shell().querySelectorAll('.ag-collab-actor').length).toBeGreaterThan(0)
    expect(shell().innerHTML).toContain('协作视角')
    click('[data-ag-flow-view="thought"]')
    expect(shell().querySelectorAll('.ag-thought-node')).toHaveLength(2)
    expect(shell().querySelector('.ag-thought-line')).toBeTruthy()
    expect(shell().innerHTML).toContain('思维链视角')
    click('[data-ag-flow-view="process"]')
    expect(shell().querySelectorAll('.ag-collab-actor')).toHaveLength(0)
    expect(shell().querySelectorAll('.ag-biz-node').length).toBeGreaterThan(0)
  })

  it('实时分析左侧显示智能体名册，底部事件流可选中节点并收起', () => {
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-flow-debug', flow: {
      flowId: 'f5', anomaly: { object: 'EQ-BODY-01', type: '停机' }, nodes: [
        { node_id: 's', parent_id: null, event: 'start', title: '异常触发', detail: '停机', lane: '设备', status: 'done' },
        { node_id: 'v', parent_id: 's', event: 'task', title: '评估交期', detail: '交期风险', lane: '事件', status: 'done' },
      ], edges: [],
    } } }))
    click('[data-ag-source="business"]')
    expect(shell().querySelectorAll('.ag-agent')).toHaveLength(4)
    expect(shell().querySelectorAll('.ag-owl-item')).toHaveLength(0)
    expect(shell().querySelectorAll('.ag-stream-row').length).toBeGreaterThanOrEqual(3)
    expect(shell().querySelector('.ag-stream-panel')?.className).toContain('is-collapsed')
    click('[data-ag-stream-toggle]')
    expect(shell().querySelector('.ag-stream-panel')?.className).not.toContain('is-collapsed')
    click('[data-ag-stream-node="v"]')
    expect(shell().querySelector('[data-ag-biz-node="v"]')?.className).toContain('is-selected')
    click('[data-ag-stream-toggle]')
    expect(shell().querySelector('.ag-stream-panel')?.className).toContain('is-collapsed')
    click('[data-ag-stream-toggle]')
    expect(shell().querySelector('.ag-stream-panel')?.className).not.toContain('is-collapsed')
  })

  it('企业本体模式不显示流程视图入口，实时分析才显示三种视图', () => {
    expect(shell().querySelectorAll('[data-ag-flow-view]')).toHaveLength(0)
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-flow-debug', flow: {
      flowId: 'f6', anomaly: { object: 'EQ-BODY-01', type: '停机' }, nodes: [
        { node_id: 's', parent_id: null, event: 'start', title: '异常触发', detail: '停机', lane: '设备', status: 'done' },
      ], edges: [],
    } } }))
    expect(shell().querySelector('[data-ag-flow-view="network"]')).toBeFalsy()
    expect(shell().querySelectorAll('[data-ag-flow-view]')).toHaveLength(3)
  })

  it('设备/事件/人工视角可筛选环节并列出可点击摘要', () => {
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-flow-debug', flow: {
      flowId: 'f4', anomaly: { object: 'EQ-BODY-01', type: '停机' }, nodes: [
        { node_id: 's', parent_id: null, event: 'start', title: '异常触发', detail: '停机', lane: '设备', status: 'done' },
        { node_id: 'd', parent_id: 's', event: 'task', title: '采集证据', detail: '设备台账与排程', lane: '设备', status: 'done' },
        { node_id: 'v', parent_id: 'd', event: 'task', title: '评估交期', detail: '交期风险与插单', lane: '事件', status: 'done' },
        { node_id: 'e', parent_id: 'v', event: 'confirmation', title: '人工确认改派', detail: '等待计划确认', lane: '人工', status: 'waiting' },
      ], edges: [],
    } } }))
    click('[data-ag-source="business"]')
    expect(shell().querySelector('[data-ag-perspective="device"] i')?.textContent).toBe('2')
    expect(shell().querySelector('[data-ag-perspective="event"] i')?.textContent).toBe('1')
    expect(shell().querySelector('[data-ag-perspective="human"] i')?.textContent).toBe('1')
    click('[data-ag-perspective="device"]')
    expect(shell().querySelector('[data-ag-biz-node="s"]')?.className).toContain('is-hit')
    expect(shell().querySelector('[data-ag-biz-node="v"]')?.className).toContain('is-dim')
    expect(shell().querySelector('.ag-persp-list')?.textContent).toContain('设备视角')
    click('[data-ag-perspective="human"]')
    click('[data-ag-perspective-node="e"]')
    expect(shell().querySelector('[data-ag-biz-node="e"]')?.className).toContain('is-selected')
    click('[data-ag-perspective="all"]')
    expect(shell().querySelector('[data-ag-biz-node="v"]')?.className).not.toContain('is-dim')
  })

  it('新增异常后逐跳取数，每次取数落一个节点并保留在画布上', async () => {
    await openAndPick()
    expect(status()).toBe('running')
    await pump(40)
    const early = nodeCount()
    expect(early).toBeGreaterThan(0)
    await pump(560)
    expect(nodeCount()).toBeGreaterThan(early)
    expect(shell().querySelector('[data-ag-node="a1"]')).toBeTruthy()
    expect(shell().querySelector('[data-ag-node="events"]')).toBeTruthy()
    expect(shell().querySelector('[data-ag-node="rules"]')).toBeTruthy()
    expect(shell().querySelector('[data-ag-node="ontology"]')).toBeTruthy()
    expect(shell().querySelectorAll('.ag-edge').length).toBeGreaterThan(4)
  })

  it('节点可以拖动，拖动后位置与连线保留', async () => {
    await openAndPick()
    await pump(60)
    const card = shell().querySelector('[data-ag-node="a1"]') as HTMLElement
    expect(card).toBeTruthy()
    const before = Number.parseFloat(card.style.left)
    card.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100, button: 0 }))
    card.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 180, clientY: 140 }))
    card.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 180, clientY: 140 }))
    const moved = shell().querySelector('[data-ag-node="a1"]') as HTMLElement
    expect(Number.parseFloat(moved.style.left)).toBeGreaterThan(before)
    expect(Number.parseFloat(moved.style.top)).toBeGreaterThan(26)
    expect(shell().querySelectorAll('.ag-edge').length).toBeGreaterThan(0)
  })

  it('缩放按钮改变画布比例，复位回到 100%', async () => {
    await openAndPick()
    await pump(60)
    click('[data-ag-zoom-in]')
    expect(shell().querySelector('.ag-zoom-layer')?.getAttribute('style')).toContain('scale(1.2)')
    expect(shell().innerHTML).toContain('120%')
    click('[data-ag-zoom-out]')
    click('[data-ag-zoom-reset]')
    expect(shell().querySelector('.ag-zoom-layer')?.getAttribute('style')).toContain('scale(1)')
    expect(shell().innerHTML).toContain('100%')
  })

  it('拖动画布空白处可以平移视图', async () => {
    await openAndPick()
    await pump(60)
    const stage = shell().querySelector('.ag-stage') as HTMLElement
    stage.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 300, clientY: 200, button: 0 }))
    stage.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 120, clientY: 200 }))
    stage.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, clientX: 120, clientY: 200 }))
    expect(stage.scrollLeft).toBeGreaterThan(0)
  })

  it('节奏刻意放慢：六秒内只推进到中途，不提前给结论', async () => {
    await openAndPick()
    await pump(100)
    expect(shell().querySelector('[data-ag-confirm]')).toBeFalsy()
    expect(shell().querySelector('[data-ag-node="w1"]')).toBeFalsy()
    expect(status()).toBe('running')
    await pump(480)
    expect(shell().querySelector('[data-ag-confirm]')).toBeTruthy()
  })

  it('取数完成后弹出人工确认，确认后追加结论节点并结束', async () => {
    await openAndPick()
    await pump(480)
    expect(shell().querySelector('[data-ag-confirm]')).toBeTruthy()
    expect(status()).toBe('awaiting')
    expect(shell().querySelector('[data-ag-node="w1"]')).toBeTruthy()
    const before = nodeCount()
    click('[data-ag-confirm-ok]')
    await pump(40)
    expect(nodeCount()).toBeGreaterThan(before)
    expect(shell().querySelector('[data-ag-node="r1"]')).toBeTruthy()
    expect(status()).toBe('done')
    expect(shell().querySelector('[data-ag-confirm]')).toBeFalsy()
  })

  it('驳回后终止分析，不生成结论节点', async () => {
    await openAndPick()
    await pump(480)
    click('[data-ag-reject]')
    expect(status()).toBe('stopped')
    expect(shell().querySelector('[data-ag-node="r1"]')).toBeFalsy()
    expect(shell().innerHTML).toContain('人工驳回')
  })

  it('手填一个快照里没有事件的编号也能走完整条链路', async () => {
    stubFetch()
    click('[data-ag-add]')
    await flush()
    const input = shell().querySelector('[data-ag-input="object"]') as HTMLInputElement
    input.value = 'ZZ-01'
    click('[data-ag-submit]')
    await pump(480)
    expect(shell().querySelector('[data-ag-node="a1"]')).toBeTruthy()
    expect(shell().querySelector('[data-ag-node="j6"]')).toBeTruthy()
    expect(shell().querySelector('[data-ag-confirm]')).toBeTruthy()
  })

  it('物料异常会并行取订单与工单，节点按依赖串成链路', async () => {
    stubFetch()
    click('[data-ag-add]')
    await flush()
    const input = shell().querySelector('[data-ag-input="object"]') as HTMLInputElement
    input.value = 'MAT-KIT-06'
    click('[data-ag-submit]')
    await pump(480)
    expect(shell().querySelector('[data-ag-node="instance"]')).toBeTruthy()
    expect(shell().querySelector('[data-ag-node="orders"]')).toBeTruthy()
    expect(shell().querySelector('[data-ag-node="wo"]')).toBeTruthy()
    expect(shell().querySelector('[data-ag-confirm]')).toBeTruthy()
    expect(shell().innerHTML).toContain('齐套')
  })

  it('对象编号不合法时给出提示且不启动分析', async () => {
    stubFetch()
    click('[data-ag-add]')
    await flush()
    const input = shell().querySelector('[data-ag-input="object"]') as HTMLInputElement
    input.value = 'x'
    click('[data-ag-submit]')
    expect(shell().innerHTML).toContain('对象编号需为')
    expect(nodeCount()).toBe(0)
    expect(status()).toBe('done')
  })

  it('点击节点在右侧显示请求与返回，节点不会因查看而消失', async () => {
    await openAndPick()
    await pump(480)
    const before = nodeCount()
    click('[data-ag-node="events"]')
    expect(shell().querySelector('.ag-detail')).toBeTruthy()
    expect(shell().innerHTML).toContain('scenarios/events')
    expect(shell().innerHTML).toContain('数据集')
    expect(nodeCount()).toBe(before)
  })

  it('停止后保留已生成的节点，并标记为已停止', async () => {
    await openAndPick()
    await pump(60)
    click('[data-ag-stop]')
    expect(status()).toBe('stopped')
    expect(nodeCount()).toBeGreaterThan(0)
  })

  it('新环节由右侧思考中枢拉光束写入，不重复推送就不再重绘', () => {
    const box = (left: number, top: number, width: number, height: number): DOMRect => ({
      left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}),
    })
    const original = Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect')
    Element.prototype.getBoundingClientRect = function (this: Element): DOMRect {
      if (this.classList.contains('ag-biz-content')) return box(0, 0, 900, 500)
      if (this.classList.contains('ag-neuron-visual')) return box(760, 80, 240, 170)
      if (this.classList.contains('ag-brain-panel')) return box(600, 0, 280, 500)
      if (this.classList.contains('ag-page')) return box(0, 0, 1200, 700)
      if (this.hasAttribute('data-ag-agent')) return box(10, 200, 206, 56)
      if (this.hasAttribute('data-ag-biz-node')) return box(320, 40, 220, 88)
      return box(0, 0, 0, 0)
    }
    try {
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-flow-debug', flow: { flowId: 'fb', anomaly: { object: 'EQ-BODY-01' }, nodes: [], edges: [] } } }))
      const event = {
        flow_id: 'fb', event: 'start', node_id: 's', parent_id: null, title: '异常触发',
        detail: '停机', lane: '感知', status: 'done', requires_confirmation: false, confirmation_prompt: '', options: [],
      }
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-process', events: [event] } }))
      vi.advanceTimersByTime(140)
      expect((shell().querySelector('[data-ag-biz-node="s"]') as HTMLElement).className).toContain('is-writing')
      expect(shell().querySelector('.ag-brain-beam-path')).toBeTruthy()
      expect(shell().querySelector('.ag-brain-beam-dot')).toBeTruthy()
      expect(shell().querySelector('.ag-brain-draw')?.textContent).toContain('正在绘制')
      expect(shell().querySelector('.ag-neuron-visual')?.className).toContain('is-emitting')
      vi.advanceTimersByTime(1000)
      expect(shell().querySelector('.ag-brain-draw')).toBeFalsy()
      expect((shell().querySelector('[data-ag-biz-node="s"]') as HTMLElement).className).not.toContain('is-writing')
      vi.advanceTimersByTime(400)
      expect(shell().querySelector('.ag-brain-beam-item')).toBeFalsy()
      // 宿主重复推送同一批事件时不应重绘，否则整页会像在反复刷新。
      const rendered = shell().querySelector('[data-ag-biz-node="s"]') as HTMLElement
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'hangyu-process', events: [event] } }))
      expect(shell().querySelector('[data-ag-biz-node="s"]')).toBe(rendered)
    } finally {
      if (original) Object.defineProperty(Element.prototype, 'getBoundingClientRect', original)
    }
  })
})
