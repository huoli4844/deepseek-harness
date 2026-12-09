// @vitest-environment jsdom
/** 验证设备投影与厂长交互：设备状态、小时排期、检修冲突和共享责任不漂移；不依赖生产接口。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { parseChartSpec } from '../../yuanshu-workbench/src/client/charts/model.ts'

const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
const machineSchema = z.object({ id: z.string(), factoryId: z.string(), status: z.string(), category: z.string(),
  hours: z.number(), output: z.number(), metric: z.object({ value: z.number(), samples: z.array(z.number()) }) })
const vmSchema = z.object({ all: z.array(machineSchema), machines: z.array(machineSchema), selected: machineSchema.nullable(),
  chart: z.unknown(), trend: z.unknown(), history: z.unknown(), outputHistory: z.unknown(),
  outputTotal: z.number().nullable(), telemetryAlert: z.boolean(),
  counts: z.object({ total: z.number(), running: z.number(), waiting: z.number(), fault: z.number(),
    maintenance: z.number(), ready: z.number() }),
  conflicts: z.array(z.object({ equipmentId: z.string(), maintenanceId: z.string(), taskId: z.string() })),
  tasks: z.array(z.object({ id: z.string(), equipmentId: z.string(), start: z.string(), end: z.string() })),
  maintenance: z.array(z.object({ duration: z.string(), kind: z.string(), state: z.string() })),
  person: z.object({ name: z.string() }).nullable(), order: z.object({ id: z.string() }).nullable(),
})
function select(id: string, equipmentId: string | null = null, filter = 'all', range = 'week') {
  return vmSchema.parse(JSON.parse(String(window.eval(`JSON.stringify(window.HangyuOperating.equipmentDesk.select('${id}',${equipmentId ? `'${equipmentId}'` : 'null'},'${filter}','${range}'))`))))
}
function click(selector: string) { document.querySelector<HTMLButtonElement>(selector)!.click() }
beforeEach(async () => {
  vi.useFakeTimers()
  document.body.innerHTML = '<div class="brain-alt-views"><section data-brain-panel="equipment" class="is-active"></section></div>'
  for (const file of ['brain-operating-data.js', 'brain-manufacturing-data.js', 'brain-equipment-data.js',
    'brain-equipment-model.js', 'brain-equipment-view.js', 'brain-equipment.js']) {
    window.eval(await readFile(resolve(root, file), 'utf8'))
  }
})
afterEach(() => { document.body.innerHTML = ''; vi.useRealTimers() })

it('四厂设备状态计数封闭，关键设备与共享工单数据一致', () => {
  for (const id of ['hefei', 'tianjin', 'nanchang', 'luan']) {
    const vm = select(id)
    expect(vm.all).toHaveLength(6)
    expect(vm.all.every(item => item.factoryId === id)).toBe(true)
    expect(vm.counts.total).toBe(vm.counts.running + vm.counts.waiting + vm.counts.fault + vm.counts.maintenance + vm.counts.ready)
    for (const machine of vm.all) expect(machine.metric.samples.at(-1)).toBe(machine.metric.value)
    expect(() => parseChartSpec(vm.chart)).not.toThrow()
    expect(() => parseChartSpec(vm.trend)).not.toThrow()
    const history = parseChartSpec(vm.history)
    if (history.kind !== 'combo') throw new Error('历史工作曲线必须支持计划与实际对照')
    expect(history.data.labels).toHaveLength(7)
    expect(history.data.series[0]?.values.at(-1)).toBe(vm.selected?.hours)
    expect(history.data.series[1]?.values.every(value => value === 8)).toBe(true)
    const output = parseChartSpec(vm.outputHistory)
    if (output.kind !== 'combo') throw new Error('历史产出必须为曲线')
    expect(output.data.labels).toHaveLength(7)
    expect(output.data.series[0]?.values.at(-1)).toBe(vm.selected?.output)
    expect(output.data.series[0]?.values.reduce((sum, value) => sum + value, 0)).toBe(vm.outputTotal)
  }
  const hf = select('hefei', 'EQ-HF-01')
  expect(hf.selected).toMatchObject({ category: 'waiting', status: '待前序', hours: 6.8, output: 184 })
  expect(hf.order?.id).toBe('HY-025')
  expect(hf.person?.name).toBe('陈明')
  const la = select('luan', 'EQ-LA-01')
  expect(la.selected?.category).toBe('fault')
  expect(la.telemetryAlert).toBe(true)
  expect(la.maintenance[0]).toMatchObject({ duration: '3.0', kind: '故障恢复', state: '待质量验收' })
  expect(select('nanchang', 'EQ-NC-01').selected?.category).toBe('waiting')
})

it('检修时长与计划冲突可追溯，筛选和当日排期不越过范围', () => {
  const vm = select('hefei')
  expect(vm.conflicts.length).toBeGreaterThan(0)
  expect(vm.conflicts.every(item => vm.tasks.some(task => task.id === item.taskId && task.equipmentId === item.equipmentId))).toBe(true)
  const gantt = parseChartSpec(vm.chart)
  if (gantt.kind !== 'gantt') throw new Error('设备排期必须为甘特图')
  expect(new Set(gantt.tasks.map(task => task.lane)).size).toBe(6)
  expect(gantt.tasks.filter(task => task.lane === 'MC-017').length).toBe(2)
  expect(gantt.tasks.filter(task => task.focused)).toHaveLength(2)
  expect(gantt.tasks.filter(task => task.selected)).toHaveLength(1)
  expect(gantt.tasks.find(task => task.selected)?.lane).toBe('MC-017')
  expect(select('hefei', 'EQ-HF-01').maintenance[0]?.duration).toBe('1.0')
  const today = parseChartSpec(select('hefei', null, 'all', 'today').chart)
  if (today.kind !== 'gantt') throw new Error('当日排期必须为甘特图')
  expect(today.tasks.every(task => Date.parse(task.start) >= Date.parse('2026-12-07T00:00:00+08:00')
    && Date.parse(task.end) <= Date.parse('2026-12-08T00:00:00+08:00'))).toBe(true)
  const empty = select('hefei', 'EQ-HF-01', 'fault')
  expect(empty.selected).toBeNull()
  expect(empty.chart).toBeNull()
  expect(select('hefei', 'EQ-HEFEI-A3').outputHistory).toBeNull()
  const running = select('tianjin', null, 'running')
  expect(running.machines.every(item => item.category === 'running')).toBe(true)
})

it('矩阵、排期选择和外部设备上下文联动，空筛选不保留旧详情', () => {
  expect(document.querySelectorAll('[data-ed-machine]')).toHaveLength(6)
  expect(document.querySelector('[data-equipment-chart="history"]')).toBeTruthy()
  click('[data-ed-signal="current"]')
  expect(document.querySelector('[data-equipment-chart="telemetry"]')).toBeTruthy()
  click('[data-ed-signal="history"]')
  expect(document.querySelector('.ed-history')?.textContent).toContain('实际截至 16:00')
  click('[data-ed-signal="output"]')
  expect(document.querySelector('[data-equipment-chart="output-history"]')).toBeTruthy()
  expect(document.querySelector('.ed-output-history')?.textContent).toContain('今日产出')
  const chart = document.querySelector('[data-equipment-chart="schedule"]')
  const second = document.querySelector<HTMLButtonElement>('[data-ed-machine="EQ-HF-02"]')!
  second.dispatchEvent(new Event('pointerover', { bubbles: true }))
  expect(document.querySelector('.ed-matrix-preview')?.textContent).toContain('三坐标检测单元')
  expect(document.querySelector('.ed-current')?.textContent).toContain('MC-017')
  expect(document.querySelector('[data-equipment-chart="schedule"]')).toBe(chart)
  second.dispatchEvent(new Event('pointerout', { bubbles: true }))
  expect(document.querySelector('.ed-matrix-preview')?.textContent).toContain('MC-017')
  expect(second.textContent).toBe('01')
  second.click()
  const selectedChart = parseChartSpec(JSON.parse(document.querySelector('[data-equipment-chart="schedule"]')!
    .getAttribute('data-chart-spec')!))
  if (selectedChart.kind !== 'gantt') throw new Error('设备排期必须为甘特图')
  expect(selectedChart.tasks.find(task => task.selected)?.lane).toBe('CMM-01')
  expect(selectedChart.tasks.filter(task => task.focused).every(task => task.lane === 'CMM-01')).toBe(true)
  click('[data-ed-plant="luan"]')
  expect(document.querySelector('.ed-current')?.textContent).toContain('HT-02')
  expect(document.querySelector('.ed-maintenance')?.textContent).toContain('试炉合格')
  window.dispatchEvent(new CustomEvent('hangyu-equipment-chart-select', { detail: { index: 1 } }))
  expect(document.querySelector('.ed-task-focus')?.textContent).toContain('待人工确认')
  expect(document.querySelector('.ed-current')?.textContent).toContain('HT-03')
  click('[data-ed-plant="hefei"]')
  click('[data-ed-filter="fault"]')
  expect(document.querySelector('.ed-current')?.textContent).toContain('请选择其他状态')
  expect(document.querySelector('.ed-current')?.textContent).not.toContain('HT-03')
  window.dispatchEvent(new CustomEvent('hangyu-operating-navigate', { detail: { view: 'equipment', context: { equipmentId: 'EQ-NC-01' } } }))
  expect(document.querySelector('[data-brain-panel="equipment"]')?.getAttribute('data-factory-id')).toBe('nanchang')
  expect(document.querySelector('[data-ed-machine="EQ-NC-01"]')?.getAttribute('aria-pressed')).toBe('true')
  expect(document.querySelector('.ed-current')?.textContent).toContain('缺料待机')
})
