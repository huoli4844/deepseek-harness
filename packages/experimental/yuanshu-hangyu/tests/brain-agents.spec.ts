// @vitest-environment jsdom
/** 智能体动态验证阶段上限、工厂范围、图谱引用和播放控制；不执行生产或审批写入。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { parseChartSpec } from '../../yuanshu-workbench/src/client/charts/model.ts'

const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
interface AgentSession {
  ticks: Record<string, number>
  events: { agentId: string; sequence: number; at: number }[]
  waveTick: number
}
const schema = z.object({ cases: z.array(z.object({ id: z.string(), state: z.string() })), index: z.number(),
  graph: z.unknown(), waiting: z.boolean(), phaseText: z.string(), agentDetail: z.string(),
  evidence: z.array(z.string()), counts: z.object({ agents: z.number(), tasks: z.number(), pending: z.number(), closed: z.number() }),
  signals: z.array(z.object({ caseId: z.string(), label: z.string() })),
  reviews: z.array(z.object({ id: z.string(), assignees: z.array(z.string()), waitSeconds: z.number(), waitText: z.string() })),
  activities: z.array(z.object({ id: z.string(), orderId: z.string(), detail: z.string() })),
  inbox: z.object({ active: z.string(), total: z.number(), tabs: z.array(z.object({ id: z.string(), count: z.number() })),
    records: z.array(z.object({ id: z.string(), category: z.string(), occurredAt: z.string(), time: z.string() })) }),
  orders: z.array(z.object({ id: z.string(), name: z.string(), status: z.string(),
    progress: z.number(), taskId: z.string(), taskName: z.string() })),
  waveform: z.unknown(),
})
function select(factory: string, caseId = 'CASE-025', tick = 0, motion = true, signalTick = 0, messageTab = 'all',
  session: AgentSession = { ticks: {}, events: [], waveTick: 0 }) {
  return schema.parse(JSON.parse(String(window.eval(
    `JSON.stringify(window.HangyuOperating.agentDesk.select('${factory}','${caseId}','equipment',${tick},${motion},0,${signalTick},'${messageTab}',${JSON.stringify(session)}))`))))
}
function click(selector: string) { document.querySelector<HTMLButtonElement>(selector)!.click() }
beforeEach(async () => {
  vi.useFakeTimers()
  document.body.innerHTML = '<section data-brain-panel="agents" class="is-active"></section>'
  for (const file of ['brain-operating-data.js', 'brain-agents-data.js', 'brain-agents-model.js',
    'brain-agents-view.js', 'brain-agents.js']) window.eval(await readFile(resolve(root, file), 'utf8'))
  document.querySelector('[data-brain-panel]')!.classList.add('is-active')
})
afterEach(() => { document.body.innerHTML = ''; vi.clearAllTimers(); vi.useRealTimers() })

it('阶段播放不能越过人工确认，图谱节点和信息流引用完整', () => {
  const vm = select('all', 'CASE-025', 100)
  expect(vm.index).toBe(3)
  expect(vm.waiting).toBe(true)
  expect(vm.agentDetail).toContain('当前未改派')
  expect(vm.phaseText).toBe('待人工确认')
  const graph = parseChartSpec(vm.graph)
  if (graph.kind !== 'agent-network') throw new Error('必须使用受控智能体图谱')
  expect(graph.nodes).toHaveLength(23)
  expect(graph.edges.every(edge => edge.target === 'port-' + edge.source)).toBe(true)
  expect(graph.edges.every(edge => edge.source !== 'brain' && edge.target !== 'brain')).toBe(true)
  expect(graph.routes).toContainEqual({ key: 'CASE-025', source: 'equipment', target: 'schedule',
    inboundLabel: 'HT-02 温控诊断', outboundLabel: '替代炉次排程复核' })
  expect(graph.edges.some(edge => edge.active)).toBe(true)
  expect(graph.nodes.some(node => node.key.startsWith('review-'))).toBe(false)
  expect(graph.nodes.some(node => node.key === 'systems')).toBe(true)
  expect(vm.counts).toEqual({ agents: 6, tasks: 3, pending: 1, closed: 1 })
  expect(vm.evidence).toHaveLength(4)
  expect(parseChartSpec(select('all', 'CASE-025', 0, false).graph)).toMatchObject({ motion: false })
})

it('人工审核卡片已移除，处理人和等待信息保留在归集及详情中', () => {
  const vm = select('all')
  expect(vm.signals).toHaveLength(0)
  expect(vm.reviews[0]?.assignees).toEqual(['六安生产负责人', '六安质量负责人'])
  expect(vm.reviews[0]?.waitSeconds).toBe(22 * 60)
  expect(document.querySelector('.ad-review')).toBeNull()
  click('[data-ad-motion]')
  vi.advanceTimersByTime(61000)
  expect(document.querySelector('[data-ad-wait]')?.textContent).toBe('23分 01秒')
  click('[data-ad-case="CASE-018"]')
  expect(document.querySelector('.ad-info')?.textContent).toContain('六安生产负责人')
  expect(select('nanchang').reviews).toHaveLength(0)
  click('[data-ad-case="CASE-025"]')
  click('[data-ad-agent="quality"]')
  expect(document.querySelector('.ad-human-detail')?.textContent).toContain('批准前不执行改派')
})

it('任务和智能体可用键盘调整位置，切换消息保留布局，恢复按钮回到默认位置', () => {
  const panel = document.querySelector('[data-brain-panel="agents"]')!
  const arena = document.querySelector('.ad-arena')!
  const card = document.querySelector<HTMLElement>('[data-ad-agent="equipment"]')!
  vi.spyOn(arena, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1200, 500))
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(new DOMRect(900, 50, 280, 100))
  card.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
  const left = card.style.left
  expect(parseFloat(left)).toBeCloseTo(895 / 1200 * 100)
  vi.advanceTimersByTime(4500)
  expect(panel.querySelector<HTMLElement>('[data-ad-agent="equipment"]')?.style.left).toBe(left)
  expect(panel.querySelectorAll('[data-ad-drag]')).toHaveLength(12)
  click('[data-ad-layout-reset]')
  expect(panel.querySelector<HTMLElement>('[data-ad-agent="equipment"]')?.style.left).toBe('')
})

it('周期刷新只更新消息内容，网络、端口坐标和卡片元素保持不变', () => {
  const network = document.querySelector('[data-agent-chart]')!
  const card = document.querySelector('[data-ad-agent="equipment"]')!
  const spec = network.getAttribute('data-chart-spec')
  const wave = document.querySelector('[data-agent-wave]')
  expect(document.querySelector('[data-ad-resource-tab]')?.getAttribute('data-ad-resource-tab')).toBe('log')
  expect(document.querySelector('[data-ad-resource-tab="log"]')?.getAttribute('aria-selected')).toBe('true')
  expect(document.querySelector('.ad-resources')?.classList.contains('is-log')).toBe(true)
  const sampling = vi.fn()
  window.addEventListener('hangyu-agents-wave', sampling)
  vi.advanceTimersByTime(27000)
  expect(document.querySelector('[data-agent-chart]')).toBe(network)
  expect(document.querySelector('[data-ad-agent="equipment"]')).toBe(card)
  expect(network.getAttribute('data-chart-spec')).toBe(spec)
  expect(document.querySelector('[data-agent-wave]')).toBe(wave)
  expect(sampling).toHaveBeenCalled()
  window.removeEventListener('hangyu-agents-wave', sampling)
  expect(document.querySelectorAll('.ad-message-tabs [role="tab"]')).toHaveLength(4)
  expect(document.querySelectorAll('[data-ad-plant]')).toHaveLength(0)
})

it('详情标题栏可移动且再次打开保留位置，关闭按钮和内容不承担拖动手柄', () => {
  click('[data-ad-agent="equipment"]')
  const dialog = document.querySelector<HTMLElement>('.ad-inspector')!
  const page = document.querySelector('.ad-page')!
  vi.spyOn(page, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1200, 700))
  vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue(new DOMRect(500, 150, 360, 400))
  document.querySelector('[data-ad-dialog-handle]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  const left = dialog.style.left
  expect(parseFloat(left)).toBeCloseTo(505 / 1200 * 100)
  click('[data-ad-close]')
  click('[data-ad-agent="quality"]')
  expect(document.querySelector<HTMLElement>('.ad-inspector')?.style.left).toBe(left)
})

it('各厂任务只包含参与订单，闭环成果与待到货任务不被误作执行成功', () => {
  expect(select('hefei').cases.map(item => item.id)).toEqual(['CASE-025', 'CASE-018'])
  expect(select('tianjin').cases.map(item => item.id)).toEqual(['CASE-025', 'CASE-021'])
  expect(select('luan').cases.map(item => item.id)).toEqual(['CASE-025'])
  expect(select('nanchang', 'CASE-021', 100).phaseText).toBe('采购跟踪中')
  expect(select('hefei', 'CASE-018', 100).phaseText).toBe('已闭环')
  expect(select('hefei', 'CASE-018', 100).evidence.join('')).toContain('96 件检验报告')
})

it('四点五秒推进动态，暂停和选择联动，未确认阶段保持稳定', () => {
  const panel = document.querySelector('[data-brain-panel="agents"]')!
  expect(panel.getAttribute('data-stage')).toBe('0')
  vi.advanceTimersByTime(4500)
  expect(panel.getAttribute('data-stage')).toBe('1')
  click('[data-ad-motion]')
  vi.advanceTimersByTime(9000)
  expect(panel.getAttribute('data-stage')).toBe('1')
  click('[data-ad-motion]')
  vi.advanceTimersByTime(45000)
  expect(panel.getAttribute('data-stage')).toBe('3')
  const previousSignal = document.querySelector('.ad-message-list')?.textContent
  vi.advanceTimersByTime(4500)
  expect(panel.getAttribute('data-stage')).toBe('3')
  expect(document.querySelector('.ad-message-list')?.textContent).not.toBe(previousSignal)
  expect(panel.textContent).toContain('当前未改派')
  window.dispatchEvent(new CustomEvent('hangyu-agent-chart-select', { detail: { index: 5 } }))
  expect(document.querySelector('.ad-agent-title')?.textContent).toContain('质量保障')
  expect(document.querySelector('.ad-inspector')?.classList.contains('is-open')).toBe(true)
  click('[data-ad-close]')
  expect(document.querySelector('.ad-inspector')?.classList.contains('is-open')).toBe(false)
  click('[data-ad-replay]')
  expect(panel.getAttribute('data-stage')).toBe('0')
  expect(panel.querySelectorAll('[data-ad-plant]')).toHaveLength(0)
  click('[data-ad-case="CASE-021"]')
  expect(panel.getAttribute('data-case-id')).toBe('CASE-021')
  expect(document.querySelectorAll('.ad-monitor [data-ad-case]')).toHaveLength(3)
  expect(document.querySelectorAll('.ad-workcard')).toHaveLength(6)
  expect(document.querySelector('.ad-resources')?.textContent).toContain('实时负载')
  click('[data-ad-agent="material"]')
  expect(document.querySelector('.ad-inspector')?.textContent).toContain('采购补料回执')
})

it('消息分类数量来自实际记录，按北京时间倒序显示且历史窗口有界', () => {
  const inbox = select('all').inbox
  expect(inbox.total).toBe(9)
  expect(inbox.tabs.map(item => item.count)).toEqual([9, 3, 3, 3])
  expect(inbox.records[0]?.time).toBe('15:59:00')
  const timestamps = inbox.records.map(item => Date.parse(item.occurredAt))
  expect(timestamps).toEqual([...timestamps].sort((a, b) => b - a))
  expect(select('all', 'CASE-025', 0, true, 0, 'review').inbox.records.every(item => item.category === 'review')).toBe(true)
  expect(select('nanchang', 'CASE-021', 0, true, 0, 'closed').inbox.records).toHaveLength(0)
  expect(select('all', 'CASE-025', 0, true, 0, 'missing').inbox.active).toBe('all')
  const events = Array.from({ length: 100 }, (_, index) => ({ agentId: ['equipment', 'material', 'quality'][index % 3]!, sequence: Math.floor(index / 3) + 1, at: 1000 + index * 900 }))
  const recent = select('all', 'CASE-025', 0, true, 0, 'all', { ticks: {}, events, waveTick: 0 }).inbox
  expect(recent.total).toBe(60)
  expect(new Set(recent.records.map(item => item.id)).size).toBe(60)
})

it('删除两块底栏，切换消息类型和刷新不会重建网络，键盘支持切换Tab', () => {
  expect(document.querySelector('.ad-bottom,.ad-process,.ad-stream')).toBeNull()
  const network = document.querySelector('[data-agent-chart]')!
  click('[data-ad-tab="review"]')
  expect(document.querySelector('[data-ad-tab="review"]')?.getAttribute('aria-selected')).toBe('true')
  expect(document.querySelectorAll('.ad-message')).toHaveLength(3)
  vi.advanceTimersByTime(4500)
  expect(document.querySelector('[data-agent-chart]')).toBe(network)
  expect(document.querySelector('[data-ad-tab="review"]')?.getAttribute('aria-selected')).toBe('true')
  expect(document.querySelectorAll('.ad-message')).toHaveLength(5)
  expect(document.querySelector('.ad-message time')?.textContent).toBe('16:00:03')
  document.querySelector('[data-ad-tab="review"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  expect(document.querySelector('[data-ad-tab="procurement"]')?.getAttribute('aria-selected')).toBe('true')
  expect(document.querySelector<HTMLElement>('.ad-info')?.style.left).toBe('')
  click('[data-ad-agent="equipment"]')
  click('[data-ad-close]')
  expect(document.querySelector('[data-ad-tab="procurement"]')?.getAttribute('aria-selected')).toBe('true')
})

it('智能体使用各自的到达时刻，只更新收到消息的卡片而不同时刷新', () => {
  const equipment = document.querySelector('[data-ad-agent="equipment"]')!
  const material = document.querySelector('[data-ad-agent="material"]')!
  const order = document.querySelector('[data-ad-agent="order"]')!
  const originalMaterialHeader = material.firstElementChild
  const originalOrderHeader = order.firstElementChild
  vi.advanceTimersByTime(899)
  expect(equipment.getAttribute('data-sequence')).toBe('0')
  vi.advanceTimersByTime(1)
  expect(equipment.getAttribute('data-sequence')).toBe('1')
  expect(material.getAttribute('data-sequence')).toBe('0')
  expect(material.firstElementChild).toBe(originalMaterialHeader)
  expect(order.firstElementChild).toBe(originalOrderHeader)
  vi.advanceTimersByTime(800)
  expect(material.getAttribute('data-sequence')).toBe('1')
  expect(order.getAttribute('data-sequence')).toBe('0')
  expect(order.firstElementChild).toBe(originalOrderHeader)
  vi.advanceTimersByTime(1000)
  expect(order.getAttribute('data-sequence')).toBe('1')
  const times = [...document.querySelectorAll('.ad-message time')].slice(0, 3).map(item => item.getAttribute('datetime'))
  expect(new Set(times).size).toBe(3)
})

it('订单状态、事项和完成度来自共享订单，闭环终检不把整个订单误标为完成', () => {
  const vm = select('all')
  expect(vm.orders.map(order => [order.id, order.progress])).toEqual([['HY-025', 76], ['HY-021', 58], ['HY-018', 92]])
  expect(vm.orders[0]).toMatchObject({ name: '新能源壳体协同订单', status: '交付风险', taskId: 'WO-025-A', taskName: '壳体热处理' })
  expect(document.querySelector('.ad-monitor')?.textContent).toContain('订单监控')
  expect(document.querySelector('.ad-monitor')?.textContent).toContain('完成度 92%')
  expect(document.querySelector('.ad-core')?.textContent).not.toContain('大模型')
  expect([...document.querySelectorAll('.ad-workcard h2')].every(item => item.textContent?.endsWith('智能体'))).toBe(true)
  expect(document.querySelector('.ad-systems')?.textContent).toMatch(/设备采集.*ERP.*MES.*QMS/)
  expect(document.querySelector('.ad-review')).toBeNull()
  const wave = parseChartSpec(vm.waveform)
  expect(wave.kind).toBe('waveform')
  if (wave.kind === 'waveform') expect(wave.channels).toHaveLength(7)
})

it('波形面板内切换日志，独立消息追加时间和状态且保留波形根', () => {
  const wave = document.querySelector('[data-agent-wave]')
  expect(document.querySelector('.ad-resources')?.classList.contains('is-collapsed')).toBe(false)
  click('[data-ad-resource-tab="log"]')
  expect(document.querySelector('.ad-resources')?.classList.contains('is-collapsed')).toBe(false)
  expect(document.querySelector('.ad-resources')?.classList.contains('is-log')).toBe(true)
  expect(document.querySelectorAll('.ad-log-row')).toHaveLength(6)
  vi.advanceTimersByTime(900)
  const first = document.querySelector('.ad-log-row')
  expect(first?.textContent).toContain('设备保障')
  expect(first?.textContent).toContain('HT-02 温控诊断回传')
  expect(first?.querySelector('time')?.textContent).toBe('16:00:00')
  expect(first?.querySelector('em')?.textContent).toBe('已归集')
  expect(first?.textContent).not.toContain('已执行')
  click('[data-ad-resource-tab="wave"]')
  expect(document.querySelector('.ad-resources')?.classList.contains('is-log')).toBe(false)
  expect(document.querySelector('[data-agent-wave]')).toBe(wave)
  click('[data-ad-wave-toggle]')
  expect(document.querySelector('.ad-resources')?.classList.contains('is-collapsed')).toBe(true)
})
