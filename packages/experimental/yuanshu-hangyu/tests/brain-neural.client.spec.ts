// @vitest-environment jsdom
/** 神经调度台验收：业务对象、有效图谱、任务选择、时序信息流和输入安全；不连接后台。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { parseChartSpec } from '../../yuanshu-doclib/src/client/charts/model.ts'
import { neuralPacket, neuralTransit, projectNeural } from '../../yuanshu-doclib/src/client/charts/neural-geometry.ts'

const directory = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
function click(selector: string): void {
  const element = document.querySelector<HTMLButtonElement>(selector)
  if (!element) throw new Error('缺少控件：' + selector)
  element.click()
}
function currentGraph() {
  const element = document.querySelector<HTMLElement>('[data-neural-chart]')
  return parseChartSpec(JSON.parse(element?.dataset.chartSpec ?? 'null'))
}
beforeEach(async () => {
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  document.body.innerHTML = ''
  document.body.className = ''
  for (const file of ['brain-operating-data.js', 'brain-manufacturing-data.js', 'brain-equipment-data.js',
    'brain-agents-data.js', 'brain-schedule-content.js', 'brain-schedule-view.js', 'brain-neural-catalog.js', 'brain-neural-factory.js', 'brain-neural-model.js',
    'brain-neural-view.js', 'brain-neural-activity.js', 'brain-neural-access-model.js', 'brain-neural-access.js',
    'brain-neural-details.js', 'brain-neural-routing.js', 'brain-neural-monitor.js', 'brain-neural-panels.js', 'brain-neural-windows.js', 'brain-neural-hover.js', 'brain-neural-people.js', 'brain-neural-analysis.js', 'brain-neural.js']) {
    window.eval(await readFile(resolve(directory, file), 'utf8'))
  }
})
afterEach(() => {
  window.dispatchEvent(new Event('pagehide'))
  vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals()
  document.body.innerHTML = ''; document.body.className = ''
})

it('图谱只引用存在的节点，包含大脑、智能体、输入、活动、判断和输出', () => {
  const graph = currentGraph()
  expect(graph.kind).toBe('agent-network')
  if (graph.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(graph.layout).toBe('neural')
  expect(graph.nodes.filter(node => node.role === 'agent')).toHaveLength(14)
  expect(new Set(graph.nodes.map(node => node.role))).toEqual(new Set(['brain', 'agent', 'input', 'activity', 'decision', 'output']))
  expect(graph.nodes.filter(node => node.key.startsWith('machine-'))).toHaveLength(12)
  expect(graph.edges.filter(edge => edge.active)).toHaveLength(1)
  expect(graph.edges.find(edge => edge.active)?.source).toBe('HY-025')
})

it('每一个调度阶段都有可移动的信息路径，切换订单会切换关联智能体', () => {
  click('[data-nn-task="HY-018"]')
  expect(document.querySelector('[data-nn-detail]')?.textContent).toContain('HY-018')
  for (let phase = 0; phase < 10; phase++) {
    const graph = currentGraph()
    if (graph.kind !== 'agent-network') throw new Error('缺少神经网络')
    expect(graph.edges.filter(edge => edge.active), `阶段 ${phase}`).toHaveLength(1)
    if (phase === 1) expect(graph.edges.find(edge => edge.active)?.target).toBe('dispatch')
    vi.advanceTimersByTime(3600)
  }
  expect(document.querySelector('[data-nn-logs]')?.textContent).toContain('HY-018')
})

it('选择智能体展示职责，调度界面不再显示实时对话', () => {
  click('[data-nn-select="dispatch"]')
  expect(document.querySelector('[data-nn-detail]')?.textContent).toContain('生产调度智能体')
  expect(document.querySelector('[data-nn-native-chat]')).toBeNull()
  expect(document.querySelector('[data-nn-input]')).toBeNull()
  expect(document.querySelector('.nn-stage-heading')).toBeNull()
})

it('离开调度页面暂停演示推进，返回继续且不改变节点坐标', () => {
  const before = currentGraph()
  document.querySelector('.nn-shell')?.classList.remove('is-active')
  vi.advanceTimersByTime(7200)
  expect(currentGraph()).toEqual(before)
  document.querySelector('.nn-shell')?.classList.add('is-active')
  vi.advanceTimersByTime(3600)
  const after = currentGraph()
  if (before.kind !== 'agent-network' || after.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(after.nodes.map(node => [node.x, node.y, node.z])).toEqual(before.nodes.map(node => [node.x, node.y, node.z]))
})

it('空间旋转保持有限坐标，信号沿路径运动且不超出端点', () => {
  const point = projectNeural({ x: 1, y: 0, z: 0 }, Math.PI / 2, 0, 100, 200, 200)
  expect(point.x).toBeCloseTo(200)
  expect(point.z).toBeCloseTo(-1)
  expect(neuralPacket({ x: 0, y: 0, z: 0 }, { x: 10, y: 20, z: 0 }, 0.5)).toEqual({ x: 5, y: 10, z: 0 })
  expect(neuralPacket(point, point, 5)).toEqual(point)
  expect(neuralTransit(900)).toEqual({ visible: true, progress: 0.5 })
  expect(neuralTransit(1800)).toEqual({ visible: false, progress: 1 })
  expect(neuralTransit(3600)).toEqual({ visible: false, progress: 1 })
})

it('订单与部门任务按页签切换，部门工单仍关联正确订单', () => {
  click('[data-nn-task-tab="departments"]')
  expect(document.querySelectorAll('[data-nn-task]')).toHaveLength(3)
  click('[data-nn-task="WO-025-A"]')
  expect(document.querySelector('[data-nn-detail]')?.textContent).toContain('HY-025')
  expect(document.querySelector('[data-nn-detail]')?.textContent).toContain('壳体热处理')
  click('[data-nn-task-tab="orders"]')
  expect(document.querySelectorAll('[data-nn-task]')).toHaveLength(2)
})

it('各智能体按独立节奏计数，实时趋势满足共享图表契约', () => {
  const before = [...document.querySelectorAll('[data-nn-count]')].map(item => item.textContent)
  vi.advanceTimersByTime(1000)
  const after = [...document.querySelectorAll('[data-nn-count]')].map(item => item.textContent)
  expect(after[0]).not.toBe(before[0])
  expect(after[1]).toBe(before[1])
  for (const element of document.querySelectorAll<HTMLElement>('[data-neural-metric]')) {
    expect(() => parseChartSpec(JSON.parse(element.dataset.chartSpec ?? 'null'))).not.toThrow()
  }
  click('[data-nn-monitor-tab="occupancy"]')
  expect(document.querySelector<HTMLElement>('[data-nn-logs]')?.hidden).toBe(true)
  expect(document.querySelector<HTMLElement>('[data-neural-metric="occupancy"]')?.hidden).toBe(false)
})

it('归集消息按类型筛选，人工审核保留待处理人及等待时间', () => {
  click('[data-nn-inbox-tab="review"]')
  expect(document.querySelectorAll('.nn-message:not(.is-review)')).toHaveLength(0)
  expect(document.querySelector('[data-nn-inbox]')?.textContent).toContain('六安生产负责人')
  expect(document.querySelector('[data-nn-inbox]')?.textContent).toContain('已等待')
  click('[data-nn-inbox-tab="procurement"]')
  expect(document.querySelectorAll('.nn-message:not(.is-procurement)')).toHaveLength(0)
})

it('默认只开启任务监控与消息中心，星云只呈现任务与工单节点', () => {
  expect(document.querySelector<HTMLElement>('[data-nn-window="tasks"]')?.hidden).toBe(false)
  expect(document.querySelector<HTMLElement>('[data-nn-window="inbox"]')?.hidden).toBe(false)
  for (const id of ['agents', 'systems', 'monitor', 'people']) {
    expect(document.querySelector<HTMLElement>(`[data-nn-window="${id}"]`)?.hidden, id).toBe(true)
  }
  expect(document.querySelector('[data-nn-task-focus]')?.getAttribute('aria-pressed')).toBe('true')
  expect(document.querySelector('[data-nn-window="inbox"] header [data-nn-inbox-mine]')).not.toBeNull()
  expect(document.querySelector('.nn-inbox-tools')).toBeNull()
  const categories = Array.from(document.querySelectorAll<HTMLElement>('[data-nn-category]'))
  expect(categories.filter(button => button.getAttribute('aria-pressed') === 'true').map(button => button.dataset.nnCategory).sort()).toEqual(['task', 'workorder'])
  const graph = currentGraph()
  if (graph.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(graph.nodes.some(node => node.hidden)).toBe(true)
  expect(graph.nodes.filter(node => !node.hidden).every(node => ['task', 'workorder', 'brain'].includes(String(node.category)))).toBe(true)
  expect(graph.nodes.find(node => node.key === 'HY-025')?.hidden).toBe(false)
})

it('消息中心“与我相关”跟随选中任务并保留待审核消息', () => {
  const inbox = () => document.querySelector('[data-nn-inbox]')?.textContent ?? ''
  click('[data-nn-inbox-mine]')
  expect(document.querySelector('[data-nn-inbox-mine]')?.getAttribute('aria-pressed')).toBe('true')
  expect(inbox()).toContain('替代炉次方案提交人工审核')
  expect(inbox()).not.toContain('96 件终检报告完成验收')
  click('[data-nn-task="HY-018"]')
  expect(inbox()).toContain('96 件终检报告完成验收')
  click('[data-nn-inbox-mine]')
  expect(document.querySelector('[data-nn-inbox-mine]')?.getAttribute('aria-pressed')).toBe('false')
})

it('按类型聚合把同类节点收进独立星云，切回自动布局不保留聚合球', () => {
  expect(document.querySelector('[data-nn-cluster-layout]')?.getAttribute('aria-pressed')).toBe('false')
  click('[data-nn-cluster-layout]')
  expect(document.querySelector('[data-nn-cluster-layout]')?.getAttribute('aria-pressed')).toBe('true')
  const spec = currentGraph()
  if (spec.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(spec.clusters?.length).toBeGreaterThan(0)
  const cluster = spec.clusters?.find(item => item.key === 'task')
  if (!cluster) throw new Error('缺少任务星云')
  const visible = spec.nodes.filter(node => !node.hidden && ['task', 'workorder'].includes(String(node.category)))
  expect(visible.length).toBeGreaterThan(0)
  for (const node of visible.filter(item => item.category === 'task')) {
    expect(Math.hypot(node.x - cluster.x, node.y - cluster.y, (node.z ?? 0) - cluster.z)).toBeLessThanOrEqual(cluster.radius + 1e-6)
  }
  for (let i = 0; i < visible.length; i++) for (let j = i + 1; j < visible.length; j++) {
    const a = visible[i]!, b = visible[j]!
    expect(Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0))).toBeGreaterThan(0.03)
  }
  click('[data-nn-cluster-layout]')
  expect(document.querySelector('[data-nn-cluster-layout]')?.getAttribute('aria-pressed')).toBe('false')
  const auto = currentGraph()
  if (auto.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(auto.clusters).toBeUndefined()
})

it('图注全部显示按钮再次点击后隐藏全部节点类型', () => {
  const showAll = document.querySelector<HTMLButtonElement>('[data-nn-show-all]')
  if (!showAll) throw new Error('缺少全部显示按钮')
  expect(showAll.textContent).toContain('全部显示')
  expect(showAll.nextElementSibling?.getAttribute('data-nn-category')).toBe('agent')
  click('[data-nn-show-all]')
  const categories = Array.from(document.querySelectorAll<HTMLElement>('[data-nn-category]'))
  expect(categories.length).toBeGreaterThan(0)
  expect(categories.every(item => item.getAttribute('aria-pressed') === 'true')).toBe(true)
  expect(showAll.getAttribute('aria-pressed')).toBe('true')
  const shown = currentGraph()
  if (shown.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(shown.nodes.some(node => node.role === 'agent' && !node.hidden)).toBe(true)
  click('[data-nn-show-all]')
  expect(categories.every(item => item.getAttribute('aria-pressed') === 'false')).toBe(true)
  expect(showAll.getAttribute('aria-pressed')).toBe('false')
  const hidden = currentGraph()
  if (hidden.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(hidden.nodes.filter(node => !node.hidden).every(node => node.role === 'brain')).toBe(true)
  click('[data-nn-show-all]')
  expect(categories.every(item => item.getAttribute('aria-pressed') === 'true')).toBe(true)
  const restored = currentGraph()
  if (restored.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(restored.nodes.some(node => node.role === 'agent' && !node.hidden)).toBe(true)
})

it('图注可关闭文字标签并重新开启', () => {
  const checkbox = document.querySelector<HTMLInputElement>('[data-nn-show-labels]')
  if (!checkbox) throw new Error('缺少文字标签开关')
  expect(checkbox.checked).toBe(true)
  const initial = currentGraph()
  if (initial.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(initial.showLabels).toBe(true)
  checkbox.checked = false
  checkbox.dispatchEvent(new Event('change', { bubbles: true }))
  const hidden = currentGraph()
  if (hidden.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(hidden.showLabels).toBe(false)
  checkbox.checked = true
  checkbox.dispatchEvent(new Event('change', { bubbles: true }))
  const restored = currentGraph()
  if (restored.kind !== 'agent-network') throw new Error('缺少神经网络')
  expect(restored.showLabels).toBe(true)
})

it('连续切换聚合布局不会清空星云节点和聚类坐标', () => {
  for (let round = 1; round <= 9; round++) {
    click('[data-nn-cluster-layout]')
    const spec = currentGraph()
    if (spec.kind !== 'agent-network') throw new Error('缺少神经网络')
    expect(spec.nodes.length, `第 ${round} 次切换节点数`).toBeGreaterThan(0)
    expect(spec.nodes.some(node => !node.hidden), `第 ${round} 次切换可见节点`).toBe(true)
    expect(Boolean(spec.clusters), `第 ${round} 次切换聚类状态`).toBe(round % 2 === 1)
  }
})

it('异构接入覆盖两厂八条链路，设备计数随工厂筛选收敛', () => {
  expect(document.querySelector('[data-nn-systems]')).toBeNull()
  expect(document.querySelector('[data-neural-metric="resources"]')).toBeNull()
  expect(document.querySelector('[data-nn-access-count]')?.textContent).toBe('8/8 在线')
  for (const factory of ['hefei', 'luan']) {
    click(`[data-nn-access-factory="${factory}"]`)
    expect(document.querySelectorAll('[data-nn-access-type]')).toHaveLength(4)
    expect(document.querySelector('[data-nn-access-type="device"]')?.textContent).toContain('6 台')
    expect(document.querySelector('[data-nn-access-count]')?.textContent).toBe('4/4 在线')
  }
})

it('两厂范围内不显示其他工厂接入入口', () => {
  expect(document.querySelector('[data-nn-access-factory="nanchang"]')).toBeNull()
  expect(document.querySelector('[data-nn-access-factory="tianjin"]')).toBeNull()
  expect(document.querySelector('[data-nn-access]')?.textContent).toContain('2 厂链路')
})

it('双段路由在星云接入与内部同步之间切换，到达后清理流星', () => {
  expect(JSON.parse(String(window.eval('JSON.stringify(window.HangyuNeuralRouting.segment(true, 1200))'))))
    .toMatchObject({ inner: false, phase: '接入星云' })
  expect(JSON.parse(String(window.eval('JSON.stringify(window.HangyuNeuralRouting.segment(true, 1800))'))))
    .toMatchObject({ inner: true, phase: '同步智慧脑' })
  expect(JSON.parse(String(window.eval('JSON.stringify(window.HangyuNeuralRouting.segment(false, 1200))'))))
    .toMatchObject({ inner: false, phase: '分发外部' })
  expect(window.eval('window.HangyuNeuralRouting.segment(false, 2400)')).toBeNull()
  const result = String(window.eval(`JSON.stringify(window.HangyuNeuralRouting.gateway({x:100,y:100},{x:300,y:100},[
    {key:'brain',x:100,y:100},{key:'left',x:20,y:100},{key:'right',x:180,y:100}]))`))
  expect(JSON.parse(result)).toMatchObject({ point: { key: 'right' } })
})

it('带图标按钮仅控制主浮窗，支持显隐高亮与布局恢复', () => {
  const root = document.querySelector('.nn-shell')
  if (!root) throw new Error('缺少星云空间')
  Object.defineProperty(root, 'clientWidth', { configurable: true, value: 1280 })
  Object.defineProperty(root, 'clientHeight', { configurable: true, value: 720 })
  click('[data-nn-reset-windows]')
  expect(document.querySelectorAll('.nn-window')).toHaveLength(7)
  expect(document.querySelector('[data-nn-agent-toggle]')).toBeNull()
  expect(document.querySelector('[data-nn-hide-agent]')).toBeNull()
  expect(document.querySelectorAll('[data-nn-window-toggle] svg use')).toHaveLength(7)
  click('[data-nn-hide-window="tasks"]')
  expect(document.querySelector<HTMLElement>('[data-nn-window="tasks"]')?.hidden).toBe(true)
  expect(document.querySelector('[data-nn-window-toggle="tasks"]')?.getAttribute('aria-pressed')).toBe('false')
  click('[data-nn-window-toggle="tasks"]')
  expect(document.querySelector<HTMLElement>('[data-nn-window="tasks"]')?.hidden).toBe(false)
  expect(document.querySelector('[data-nn-window-toggle="tasks"]')?.getAttribute('aria-pressed')).toBe('true')
  const header = document.querySelector<HTMLElement>('[data-nn-window="tasks"] > header')
  const panel = header?.parentElement
  if (!header || !panel) throw new Error('缺少任务浮窗')
  const x = parseFloat(panel.style.left)
  header.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  expect(parseFloat(panel.style.left)).toBe(x + 12)
  click('[data-nn-reset-windows]')
  expect(parseFloat(panel.style.left)).toBe(x)
  expect(document.querySelector<HTMLElement>('[data-nn-agent-card="dispatch"]')?.hidden).toBe(false)
})

it('悬停智能体显示实时数量和资源，悬停业务星点显示其名称与动作', () => {
  const agent = document.querySelector('[data-nn-agent-card="dispatch"]')!
  agent.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 50, clientY: 100 }))
  const tooltip = document.querySelector<HTMLElement>('.nn-hover-detail')!
  expect(tooltip.hidden).toBe(false)
  expect(tooltip.textContent).toContain('生产调度智能体')
  expect(tooltip.textContent).toContain('Token')
  const chart = document.querySelector('[data-neural-chart]')!
  chart.dispatchEvent(new CustomEvent('chart-neural-geometry', { detail: { points: [{ key: 'HY-025', x: 100, y: 100 }] } }))
  chart.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 100, clientY: 100 }))
  expect(tooltip.textContent).toContain('HY-025')
  expect(tooltip.textContent).toContain('当前动作')
  document.querySelector('.nn-shell')!.dispatchEvent(new Event('pointerleave'))
  expect(tooltip.hidden).toBe(true)
})

it('实时任务并入任务监控，工单切换时焦点显示工单编号与任务', () => {
  expect(document.querySelector('[data-nn-zone="live"]')).toBeNull()
  expect(document.querySelector('[data-nn-zone="tasks"] [data-nn-live]')).toBeNull()
  click('[data-nn-task-tab="departments"]')
  click('[data-nn-task="WO-025-A"]')
  expect(document.querySelector('[data-nn-detail]')?.textContent).toContain('壳体热处理')
  expect(document.querySelector('[data-nn-detail]')?.textContent).toContain('壳体热处理')
})

it('在岗人员监控复用班次汇总，工厂筛选关联岗位和工作成果', () => {
  expect(document.querySelector('[data-nn-people-summary]')?.textContent).toContain('51 / 54')
  expect(document.querySelectorAll('.nn-person')).toHaveLength(4)
  click('[data-nn-people-factory="luan"]')
  expect(document.querySelector('[data-nn-people-summary]')?.textContent).toContain('21 / 22')
  expect(document.querySelectorAll('.nn-person')).toHaveLength(2)
  expect(document.querySelector('[data-nn-people]')?.textContent).toContain('孙强')
  click('.nn-person[data-nn-select="P-LA-01"]')
  expect(document.querySelector('[data-nn-detail]')?.textContent).toContain('试炉报告待验收')
})

it('两大业务智能体完整覆盖十二项能力与双向本体约束，工艺未知统计不填零', () => {
  expect(document.querySelectorAll('[data-nn-agent-card]')).toHaveLength(2)
  expect(document.querySelectorAll('.nn-subagent')).toHaveLength(12)
  const graph = currentGraph()
  if (graph.kind !== 'agent-network') throw new Error('缺少神经网络')
  for (const [source, target] of [['dispatch-order', 'process-develop'], ['process-verify', 'dispatch-plan'],
    ['dispatch-execute', 'process-feedback'], ['ontology-dispatch', 'dispatch'], ['ontology-process', 'process']]) {
    expect(graph.edges.some(edge => edge.source === source && edge.target === target)).toBe(true)
  }
  expect(document.querySelector('[data-nn-count="process"]')?.textContent).toBe('—')
  click('[data-nn-select="process-verify-agent"]')
  expect(document.querySelector('[data-nn-detail]')?.textContent).toContain('设备适配')
})

it('悬停与点击共享节点详情，选中节点的关联线全部高亮', () => {
  const item = document.querySelector('[data-nn-task="HY-025"]')!
  item.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 100 }))
  const content = document.querySelector('.nn-hover-detail .nn-detail')?.innerHTML
  click('[data-nn-task="HY-025"]')
  expect(document.querySelector('[data-nn-detail]')?.innerHTML).toBe(content)
  const graph = currentGraph()
  if (graph.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(graph.edges.filter(edge => edge.highlighted).length).toBeGreaterThan(0)
  expect(graph.edges.every(edge => edge.highlighted === (edge.source === 'HY-025' || edge.target === 'HY-025'))).toBe(true)
  document.querySelector('[data-nn-task="HY-025"]')!.dispatchEvent(new MouseEvent('pointerout', { bubbles: true }))
  expect(document.querySelector<HTMLElement>('.nn-hover-detail')?.hidden).toBe(true)
})

it('人员与异构面板同宽，任务摘要和顶部节点数量不显示', () => {
  expect(document.querySelector<HTMLElement>('[data-nn-window="people"]')?.style.width)
    .toBe(document.querySelector<HTMLElement>('[data-nn-window="systems"]')?.style.width)
  expect(document.querySelector('[data-nn-live]')).toBeNull()
  expect(document.querySelector('.nn-top-meta')?.textContent).not.toContain('个节点')
})

it('实时监控位于收窄日志右侧，事件曲线与后台待接入状态区分', () => {
  const root = document.querySelector<HTMLElement>('.nn-shell')!
  Object.defineProperty(root, 'clientWidth', { configurable: true, value: 1280 })
  Object.defineProperty(root, 'clientHeight', { configurable: true, value: 720 })
  click('[data-nn-reset-windows]')
  expect(document.querySelector('[data-nn-window="logs"]')).toBeNull()
  const monitor = document.querySelector<HTMLElement>('[data-nn-window="monitor"]')!
  expect(parseFloat(monitor.style.left)).toBe(12)
  vi.advanceTimersByTime(6000)
  const element = document.querySelector<HTMLElement>('[data-neural-metric="monitor"]')!
  const traffic = parseChartSpec(JSON.parse(element.dataset.chartSpec!))
  expect(traffic.kind).toBe('combo')
  if (traffic.kind !== 'combo') throw new Error('缺少流量曲线')
  expect(traffic.data.series[0]?.values.some(value => value > 0)).toBe(true)
  click('[data-nn-monitor-tab="agents"]')
  const select = document.querySelector<HTMLSelectElement>('[data-nn-monitor-agent-scope]')!
  select.value = 'dispatch'; select.dispatchEvent(new Event('change', { bubbles: true }))
  const agents = parseChartSpec(JSON.parse(element.dataset.chartSpec!))
  if (agents.kind !== 'combo') throw new Error('缺少智能体曲线')
  expect(agents.data.series).toHaveLength(7)
  click('[data-nn-monitor-tab="logs"]')
  expect(element.hidden).toBe(true)
  expect(document.querySelector<HTMLElement>('[data-nn-logs]')?.hidden).toBe(false)
  expect(document.querySelector('[data-nn-monitor-tab="backend"]')).toBeNull()
})

it('合并监控保留日志和占用，右侧智能体占满上方空间', () => {
  const root = document.querySelector<HTMLElement>('.nn-shell')!
  Object.defineProperty(root, 'clientWidth', { configurable: true, value: 1280 })
  Object.defineProperty(root, 'clientHeight', { configurable: true, value: 720 })
  click('[data-nn-reset-windows]')
  const monitor = document.querySelector<HTMLElement>('[data-nn-window="monitor"]')!
  const people = document.querySelector<HTMLElement>('[data-nn-window="people"]')!
  const systems = document.querySelector<HTMLElement>('[data-nn-window="systems"]')!
  const agents = document.querySelector<HTMLElement>('[data-nn-window="agents"]')!
  expect(parseFloat(monitor.style.left)).toBeLessThan(parseFloat(people.style.left))
  expect(people.style.top).toBe(systems.style.top)
  expect(parseFloat(agents.style.height)).toBeGreaterThan(150)
  click('[data-nn-monitor-tab="logs"]')
  expect(monitor.querySelector<HTMLElement>('[data-nn-logs]')?.hidden).toBe(false)
  click('[data-nn-monitor-tab="occupancy"]')
  expect(monitor.querySelector<HTMLElement>('[data-neural-metric="occupancy"]')?.hidden).toBe(false)
  expect(document.querySelector('[data-nn-window-toggle="logs"]')).toBeNull()
})


it('消息中心与监控默认等宽，统一工具条提供全屏控制', () => {
  const root = document.querySelector<HTMLElement>('.nn-shell')!
  Object.defineProperty(root, 'clientWidth', { configurable: true, value: 1280 })
  Object.defineProperty(root, 'clientHeight', { configurable: true, value: 720 })
  click('[data-nn-reset-windows]')
  expect(document.querySelector<HTMLElement>('[data-nn-window="monitor"]')?.style.width)
    .toBe(document.querySelector<HTMLElement>('[data-nn-window="inbox"]')?.style.width)
  expect(document.querySelector('[data-nn-window="inbox"] h2')?.textContent).toBe('消息中心')
  expect(document.querySelector('.nn-window-manager [data-nn-fullscreen]')).not.toBeNull()
})
