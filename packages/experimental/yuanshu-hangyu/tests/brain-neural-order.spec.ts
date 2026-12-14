// @vitest-environment jsdom
/** 订单演进集成验收；验证全过程、暂停重播与台账隔离，不连接生产接口。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { parseChartSpec } from '../../yuanshu-doclib/src/client/charts/model.ts'

function click(selector: string): void {
  const button = document.querySelector<HTMLButtonElement>(selector)
  if (!button) throw new Error('缺少控件：' + selector)
  button.click()
}
function graph() {
  return parseChartSpec(JSON.parse(document.querySelector<HTMLElement>('[data-neural-chart]')?.dataset.chartSpec ?? 'null'))
}
/** 默认只显示任务与工单，需要全量节点的用例先恢复所有分类。 */
function showAllCategories(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-nn-category][aria-pressed="false"]').forEach((button) => { button.click() })
}
beforeEach(async () => {
  vi.useFakeTimers(); vi.stubGlobal('matchMedia', () => ({ matches: false }))
  document.body.innerHTML = ''; document.body.className = ''
  for (const name of ['brain-operating-data.js', 'brain-manufacturing-data.js', 'brain-equipment-data.js', 'brain-agents-data.js',
    'brain-schedule-content.js', 'brain-schedule-view.js', 'brain-neural-catalog.js', 'brain-neural-factory.js',
    'brain-neural-order-data.js', 'brain-neural-order-model.js', 'brain-neural-model.js', 'brain-neural-view.js',
    'brain-neural-activity.js', 'brain-neural-access-model.js', 'brain-neural-access.js', 'brain-neural-details.js',
    'brain-neural-routing.js', 'brain-neural-monitor.js', 'brain-neural-panels.js', 'brain-neural-windows.js',
    'brain-neural-hover.js', 'brain-neural-people.js', 'brain-neural-order-view.js', 'brain-neural-order.js', 'brain-neural-analysis.js', 'brain-neural.js']) {
    window.eval(await readFile(resolve('packages/experimental/yuanshu-hangyu/demo/brain', name), 'utf8'))
  }
})
afterEach(() => {
  window.dispatchEvent(new Event('pagehide')); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals()
  document.body.innerHTML = ''; document.body.className = ''
})

it('订单从接单逐步推进到两厂生产、交付与结算，并同步工单和消息', () => {
  expect(document.querySelector('.nn-window-manager')?.firstElementChild?.className).toBe('nn-order-island')
  click('.nn-order-toggle')
  expect(document.querySelector('.nn-order-panel')?.textContent).toContain('预计总成本198万')
  click('[data-order-action=toggle]')
  expect(document.querySelector('.nn-order-current')?.textContent).toContain('需求接入')
  expect(document.querySelector('[data-nn-task="YD-026"]')).not.toBeNull()
  vi.advanceTimersByTime(6500 * 15)
  expect(document.querySelector('.nn-order-current')?.textContent).toContain('结算复盘')
  expect(document.querySelector('.nn-order-production')?.textContent).toContain('600/600')
  expect(document.querySelector('.nn-order-kpis')?.textContent).toContain('已收款240万')
  expect(document.querySelector('[data-nn-inbox]')?.textContent).toContain('YD-026 · 结算复盘')
  click('[data-nn-task-tab=departments]')
  expect(document.querySelector('[data-nn-task="YD-026-LA"]')?.textContent).toContain('已完成')
  expect(document.querySelector('[data-nn-task="YD-026-HF"]')?.textContent).toContain('完成 100%')
  const spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  const keys = new Set(spec.nodes.map(node => node.key))
  expect(spec.edges.every(edge => keys.has(edge.source) && keys.has(edge.target))).toBe(true)
  expect(spec.nodes.length).toBeLessThanOrEqual(300)
})

it('暂停与离开页面停止推进，重新开始清理场景消息且不改变原始生产台账', () => {
  const original = String(window.eval('JSON.stringify(HangyuOperating)'))
  click('.nn-order-toggle'); click('[data-order-action=toggle]')
  vi.advanceTimersByTime(6500)
  click('[data-order-action=toggle]')
  const summary = document.querySelector('.nn-order-toggle')?.textContent
  vi.advanceTimersByTime(10000)
  expect(document.querySelector('.nn-order-toggle')?.textContent).toBe(summary)
  click('[data-order-action=next]')
  expect(document.querySelector('.nn-order-current')?.textContent).toContain('合同与交期')
  click('[data-order-action=toggle]')
  document.querySelector('.nn-shell')?.classList.remove('is-active')
  const paused = document.querySelector('.nn-order-toggle')?.textContent
  vi.advanceTimersByTime(10000)
  expect(document.querySelector('.nn-order-toggle')?.textContent).toBe(paused)
  document.querySelector('.nn-shell')?.classList.add('is-active')
  click('[data-order-action=reset]')
  expect(document.querySelector('.nn-order-toggle')?.textContent).toContain('0%')
  expect(document.querySelector('[data-nn-inbox]')?.textContent).not.toContain('YD-026')
  expect(String(window.eval('JSON.stringify(HangyuOperating)'))).toBe(original)
})

it('物流节点独立分类显隐，阶段可打开详情且任务进度保留', () => {
  showAllCategories()
  const spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.nodes.filter(node => node.category === 'logistics')).toHaveLength(9)
  click('[data-nn-category=logistics]')
  const filtered = graph()
  if (filtered.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(filtered.nodes.filter(node => node.category === 'logistics').every(node => node.hidden)).toBe(true)
  click('[data-nn-window-toggle=node]')
  click('.nn-order-toggle'); click('[data-order-node="order-flow-10"]')
  expect(document.querySelector('[data-nn-detail-key="order-flow-10"]')?.textContent).toContain('跨厂物流')
  expect(document.querySelector('.nn-order-toggle')?.textContent).toContain('0%')
})

it('订单灵动岛样式被正式HTML引用，避免展开内容失去定位', async () => {
  const html = await readFile(resolve('packages/experimental/yuanshu-hangyu/demo/brain/index.html'), 'utf8')
  expect(html).toContain('href="brain-neural-order.css?v=20261209-neural28"')
})

it('模拟订单只展示相关名称，聚焦开关可随订单切换并与分类显隐叠加', () => {
  if (document.querySelector('[data-nn-task-focus]')?.getAttribute('aria-pressed') === 'true') click('[data-nn-task-focus]')
  showAllCategories()
  click('.nn-order-toggle'); click('[data-order-action=toggle]')
  let spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.nodes.find(node => node.key === 'HY-018')?.labelVisible).toBe(false)
  expect(spec.nodes.find(node => node.key === 'HY-018')?.hidden).toBe(false)
  expect(spec.nodes.find(node => node.key === 'order-flow-10')?.labelVisible).toBe(true)
  click('[data-nn-task-focus]')
  spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.nodes.find(node => node.key === 'HY-018')?.hidden).toBe(true)
  expect(spec.nodes.find(node => node.key === 'order-flow-10')?.hidden).toBe(false)
  click('[data-nn-category=logistics]')
  spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.nodes.filter(node => node.category === 'logistics').every(node => node.hidden)).toBe(true)
  click('[data-nn-task="HY-018"]')
  spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.nodes.find(node => node.key === 'HY-018')?.hidden).toBe(false)
  expect(spec.nodes.find(node => node.key === 'order-flow-10')?.hidden).toBe(true)
  click('[data-nn-task-focus]')
  spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.nodes.find(node => node.key === 'HY-025')?.hidden).toBe(false)
  expect(spec.nodes.filter(node => node.category === 'logistics').every(node => node.hidden)).toBe(true)
  click('[data-order-action=reset]')
  spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.nodes.find(node => node.key === 'HY-018')?.labelVisible).toBeUndefined()
})

it('关闭节点详情后所有点击仅联动星云，打开开关才允许弹出详情', () => {
  click('[data-nn-select=dispatch]')
  click('[data-nn-task="HY-018"]')
  click('.nn-order-toggle'); click('[data-order-node="order-flow-10"]')
  expect(document.querySelectorAll('.nn-pinned-detail')).toHaveLength(0)
  expect(document.querySelector('[data-nn-window-toggle=node]')?.getAttribute('aria-pressed')).toBe('false')
  click('[data-nn-window-toggle=node]'); click('[data-nn-select=dispatch]')
  expect(document.querySelectorAll('.nn-pinned-detail')).toHaveLength(1)
  click('[data-nn-window-toggle=node]')
  click('[data-nn-select=process]')
  expect(document.querySelectorAll('.nn-pinned-detail:not([hidden])')).toHaveLength(0)
  expect(document.querySelector('[data-nn-window-toggle=node]')?.getAttribute('aria-pressed')).toBe('false')
})

it('点击侧栏信息覆盖隐藏条件，显示并高亮本节点及所有直接关联节点', () => {
  click('[data-nn-task-focus]')
  if (document.querySelector('[data-nn-category=agent]')?.getAttribute('aria-pressed') === 'true') click('[data-nn-category=agent]')
  click('[data-nn-select="process-verify-agent"]')
  const spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  const connected = new Set(['process-verify-agent'])
  spec.edges.forEach((edge) => {
    if (edge.source === 'process-verify-agent') connected.add(edge.target)
    if (edge.target === 'process-verify-agent') connected.add(edge.source)
  })
  for (const node of spec.nodes.filter(node => connected.has(node.key))) {
    expect(node.hidden).toBe(false)
    expect(node.highlighted).toBe(true)
    expect(node.labelVisible).toBe(true)
  }
  expect(spec.nodes.filter(node => node.highlighted)).toHaveLength(connected.size)
  expect(document.querySelectorAll('.nn-pinned-detail')).toHaveLength(0)
})

it('任务AI按钮独立分析，七秒后输出风险与经营建议且不打开节点详情', async () => {
  const original = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal')
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.open = true } })
  try {
    window.eval(await readFile(resolve('packages/experimental/yuanshu-hangyu/demo/brain/brain-panel-analysis.js'), 'utf8'))
    click('[data-nn-task-ai="HY-025"]')
    expect(document.querySelectorAll('.nn-pinned-detail')).toHaveLength(0)
    expect(document.querySelector('.panel-ai-dialog')?.textContent).toContain('正在分析')
    vi.advanceTimersByTime(7100)
    const content = document.querySelector('.panel-ai-dialog')?.textContent
    expect(content).toContain('前序与资源条件未闭环')
    expect(content).toContain('经营与闭环')
    expect(content).toContain('未经确认不改派')
    click('[data-panel-ai-close]')
    click('[data-nn-task-tab=departments]')
    click('[data-nn-task-ai="WO-025-A"]')
    vi.advanceTimersByTime(7100)
    expect(document.querySelector('.panel-ai-dialog')?.textContent).toContain('壳体热处理')
    click('[data-panel-ai-close]')
  } finally {
    if (original) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', original)
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  }
})

it('任务与设备悬停均显示分析结论及行动指导', () => {
  const task = document.querySelector('[data-nn-task="HY-025"]')!
  task.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 100 }))
  expect(document.querySelector('.nn-hover-detail')?.textContent).toContain('AI 分析结论')
  expect(document.querySelector('.nn-hover-detail')?.textContent).toContain('行动指导')
  const chart = document.querySelector('[data-neural-chart]')!
  chart.dispatchEvent(new CustomEvent('chart-neural-geometry', { detail: { points: [{ key: 'machine-0', x: 100, y: 100 }] } }))
  chart.dispatchEvent(new MouseEvent('pointermove', { bubbles:true, clientX:100, clientY:100 }))
  expect(document.querySelector('.nn-hover-detail')?.textContent).toContain('AI 分析结论')
})

it('流程线仅在传输完成后高亮，关闭可恢复，模拟订单重播清空历史', () => {
  const toggle = document.querySelector<HTMLInputElement>('[data-nn-completed-routes]')!
  expect(toggle.checked).toBe(false)
  toggle.checked = true; toggle.dispatchEvent(new Event('change', { bubbles: true }))
  click('.nn-order-toggle'); click('[data-order-action=toggle]'); click('[data-order-action=toggle]')
  let spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.edges.find(edge => edge.source === 'YD-026' && edge.target === 'order-flow-0')?.completed).toBe(false)
  vi.advanceTimersByTime(1900)
  spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.edges.find(edge => edge.source === 'YD-026' && edge.target === 'order-flow-0')?.completed).toBe(true)
  toggle.checked = false; toggle.dispatchEvent(new Event('change', { bubbles: true }))
  spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.edges.some(edge => edge.completed)).toBe(false)
  toggle.checked = true; toggle.dispatchEvent(new Event('change', { bubbles: true }))
  click('[data-order-action=reset]'); click('[data-order-action=toggle]'); click('[data-order-action=toggle]')
  spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.edges.find(edge => edge.source === 'YD-026' && edge.target === 'order-flow-0')?.completed).toBe(false)
})

it('流程与异常显隐独立控制，默认隐藏人员窗且AI使用独立图标', () => {
  showAllCategories()
  expect(document.querySelector<HTMLElement>('[data-nn-window=people]')?.hidden).toBe(true)
  expect(document.querySelector('[data-nn-task-ai] img')?.getAttribute('src')).toContain('assets/ai-analysis.svg')
  const exception = document.querySelector<HTMLInputElement>('[data-nn-show-exceptions]')!
  exception.checked = false; exception.dispatchEvent(new Event('change', { bubbles: true }))
  let spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.nodes.filter(node => node.severity === 'warning' || node.severity === 'critical').every(node => node.hidden)).toBe(true)
  expect(spec.edges.some(edge => edge.hidden)).toBe(true)
  exception.checked = true; exception.dispatchEvent(new Event('change', { bubbles: true }))
  click('.nn-order-toggle'); click('[data-order-action=toggle]'); click('[data-order-action=toggle]')
  vi.advanceTimersByTime(1900)
  const completed = document.querySelector<HTMLInputElement>('[data-nn-show-completed]')!
  completed.checked = false; completed.dispatchEvent(new Event('change', { bubbles: true }))
  spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.nodes.find(node => node.key === 'order-flow-0')?.hidden).toBe(true)
  expect(spec.edges.find(edge => edge.source === 'YD-026' && edge.target === 'order-flow-0')?.hidden).toBe(true)
  expect(spec.nodes.find(node => node.key === 'brain')?.hidden).toBe(false)
  completed.checked = true; completed.dispatchEvent(new Event('change', { bubbles: true }))
  spec = graph()
  if (spec.kind !== 'agent-network') throw new Error('缺少图谱')
  expect(spec.nodes.find(node => node.key === 'order-flow-0')?.hidden).toBe(false)
})
