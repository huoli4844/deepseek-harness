// @vitest-environment jsdom
/** 订单预演验证范围约束、成本勾稽和条件排程；不连接生产服务或改写原事实。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { parseChartSpec } from '../../yuanshu-workbench/src/client/charts/model.ts'

const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
const input = { productId: 'PA-02', customerId: 'CUS-CHERY-HF', quantity: 1200, price: 112,
  release: '2026-12-08', due: '2027-01-15', materialDate: '2026-12-10', recoveryDate: '2026-12-10',
  dailyCapacity: 720, distance: 26, transferKm: 460, shippingDays: 2 }
const schema = z.object({ errors: z.array(z.string()), plans: z.array(z.object({ id: z.string(), name: z.string(),
  gross: z.number(), revenue: z.number(), total: z.number(), margin: z.number(), finish: z.string(), onTime: z.boolean(),
  costs: z.array(z.object({ name: z.string(), value: z.number() })), tasks: z.array(z.unknown()),
  conditions: z.array(z.string()), allocations: z.array(z.object({ plant: z.string() })),
  weeks: z.array(z.object({ name: z.string(), capacity: z.number(), baseline: z.array(z.number()), inserted: z.array(z.number()) })),
  finishWeek: z.number(), dueWeek: z.number() })),
recommended: z.object({ id: z.string(), gross: z.number() }).nullable().optional() })
function evaluate(values = input, ids = ['hefei', 'tianjin', 'nanchang', 'luan']) {
  return schema.parse(JSON.parse(String(window.eval(
    `JSON.stringify(window.HangyuOrderPreview.evaluate(${JSON.stringify(values)},window.HangyuOrderPreview.snapshot(${JSON.stringify(ids)})))`))))
}
beforeEach(async () => {
  document.body.innerHTML = '<section data-brain-panel="overview"><button data-preview-open data-preview-factories="hefei,tianjin,nanchang,luan">订单效益预演</button></section>'
  for (const file of ['brain-operating-data.js', 'brain-executive-data.js', 'brain-manufacturing-data.js',
    'brain-equipment-data.js', 'brain-order-preview-data.js', 'brain-order-preview-model.js',
    'brain-order-preview-view.js', 'brain-order-preview-progress.js']) window.eval(await readFile(resolve(root, file), 'utf8'))
})
afterEach(() => { document.querySelector<HTMLButtonElement>('[data-preview-close]')?.click(); vi.useRealTimers() })
it('成本项与总成本、收入和毛利勾稽，择优限定为当前候选', () => {
  const result = evaluate()
  expect(result.errors).toEqual([])
  expect(result.plans).toHaveLength(3)
  for (const plan of result.plans) {
    expect(plan.costs.reduce((sum, cost) => sum + cost.value, 0)).toBeCloseTo(plan.total)
    expect(plan.gross).toBeCloseTo(plan.revenue - plan.total)
    expect(plan.margin).toBeCloseTo(plan.gross / plan.revenue * 100)
    parseChartSpec({ kind: 'gantt', title: plan.name, tasks: plan.tasks })
  }
  const profitable = result.plans.filter(plan => plan.onTime && plan.gross > 0)
  expect(result.recommended?.gross).toBe(Math.max(...profitable.map(plan => plan.gross)))
})
it('排除工厂后不参与路线，缺少必需工厂时给出空态', () => {
  expect(evaluate(input, ['hefei']).plans.map(plan => plan.id)).toEqual(['local'])
  expect(evaluate(input, ['tianjin', 'nanchang', 'luan']).plans).toHaveLength(0)
})
it('设备恢复假设推迟会顺延协同路线，原故障和缺料事实不改变', () => {
  const before = String(window.eval('JSON.stringify(window.HangyuOperating.equipment)'))
  const base = evaluate().plans.find(plan => plan.id === 'four')!
  const delayed = evaluate({ ...input, recoveryDate: '2027-03-01' }).plans.find(plan => plan.id === 'four')!
  expect(delayed.finish > base.finish).toBe(true)
  expect(delayed.conditions.join('')).toContain('HT-03资质与改派获批')
  expect(String(window.eval('JSON.stringify(window.HangyuOperating.equipment)'))).toBe(before)
})
it('不接受负数、缺失日期及当前四厂未补齐的许昌模具', () => {
  expect(evaluate({ ...input, quantity: -2 }).errors.length).toBeGreaterThan(0)
  expect(evaluate({ ...input, release: '' }).errors.length).toBeGreaterThan(0)
  expect(evaluate({ ...input, productId: 'PA-01' }).errors.join('')).toContain('模具')
})
it('六周占用与本单插入来自同一日排程，逐周不超产能且方案不互相累加', () => {
  const result = evaluate()
  for (const plan of result.plans) {
    let totalInserted = 0
    for (const row of plan.weeks) {
      expect(row.baseline).toHaveLength(6)
      expect(row.inserted).toHaveLength(6)
      row.baseline.forEach((value, i) => { expect(value + row.inserted[i]!).toBeLessThanOrEqual(row.capacity + 0.001) })
      totalInserted += row.inserted.reduce((sum, value) => sum + value, 0)
    }
    expect(totalInserted).toBeCloseTo(input.quantity / 0.88)
    expect(plan.finishWeek).toBeLessThanOrEqual(plan.dueWeek)
  }
  const local = result.plans.find(plan => plan.id === 'local')!
  expect(local.weeks.filter(row => row.name !== '合肥').every(row => row.inserted.every(value => value === 0))).toBe(true)
})
it('弹窗可计算和切换方案，关闭后返回总览且不提交订单', async () => {
  vi.useFakeTimers()
  window.eval(await readFile(resolve(root, 'brain-order-preview.js'), 'utf8'))
  document.querySelector<HTMLButtonElement>('[data-preview-open]')!.click()
  expect(document.querySelector('[role="dialog"]')).toBeTruthy()
  expect(document.querySelectorAll('[data-preview-plan]')).toHaveLength(0)
  expect(document.querySelector('.opv-waiting')?.textContent).toContain('等待订单效益预演')
  // 宿主iframe禁止原生表单提交，必须用用户实际点击路径验证。
  expect(document.querySelector<HTMLButtonElement>('[data-preview-calculate]')?.type).toBe('button')
  const submit = () => { document.querySelector<HTMLButtonElement>('[data-preview-calculate]')!.click() }
  submit()
  expect(document.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('0')
  expect(document.querySelector<HTMLInputElement>('[name="quantity"]')?.disabled).toBe(true)
  expect(document.querySelectorAll('[data-preview-chart]')).toHaveLength(0)
  vi.advanceTimersByTime(5000)
  expect(document.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('50')
  expect(document.querySelector('.opv-processing')?.textContent).toContain('HY-025')
  expect(document.querySelector('.opv-processing')?.textContent).toContain('24 台设备')
  submit()
  vi.advanceTimersByTime(4900)
  expect(document.querySelectorAll('[data-preview-plan]')).toHaveLength(0)
  vi.advanceTimersByTime(100)
  expect(document.querySelectorAll('[data-preview-plan]')).toHaveLength(3)
  document.querySelector<HTMLButtonElement>('[data-preview-plan="balanced"]')!.click()
  expect(document.querySelector('.opv-detail-heading')?.textContent).toContain('三厂均衡协同')
  expect(document.querySelector('.opv-recommend')?.textContent).toContain('三厂均衡协同')
  expect(document.querySelectorAll('.opv-effect-metric')).toHaveLength(4)
  expect(document.querySelectorAll('.opv-cost-legend>div')).toHaveLength(11)
  for (const chart of document.querySelectorAll<HTMLElement>('[data-preview-chart]')) {
    parseChartSpec(JSON.parse(chart.dataset.chartSpec!))
  }
  const quantity = document.querySelector<HTMLInputElement>('[name="quantity"]')!
  quantity.value = '2400'
  quantity.dispatchEvent(new Event('input', { bubbles: true }))
  expect(document.querySelectorAll('[data-preview-plan]')).toHaveLength(0)
  submit()
  vi.advanceTimersByTime(2000)
  document.querySelector<HTMLButtonElement>('[data-preview-close]')!.click()
  expect(document.querySelector('[role="dialog"]')).toBeNull()
  document.querySelector<HTMLButtonElement>('[data-preview-open]')!.click()
  expect(document.querySelector('.opv-waiting')).toBeTruthy()
  vi.advanceTimersByTime(10000)
  expect(document.querySelectorAll('[data-preview-plan]')).toHaveLength(0)
})
