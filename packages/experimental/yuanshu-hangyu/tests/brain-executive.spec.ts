// @vitest-environment jsdom
/** 经营演示投影勾稽：收入不混入产值，月份与工厂合计一致，风险不重复计算；不依赖生产接口。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { z } from 'zod'
import { parseChartSpec } from '../../yuanshu-doclib/src/client/charts/model.ts'

it('每个工厂和集团的收入、交付与图表规范保持一致', async () => {
  const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
  for (const file of ['brain-operating-data.js', 'brain-executive-data.js', 'brain-executive-model.js']) {
    window.eval(await readFile(resolve(root, file), 'utf8'))
  }
  for (const id of ['all', 'hefei', 'tianjin', 'nanchang', 'luan']) {
    const json = String(window.eval(`JSON.stringify(window.HangyuOperating.executive.select('${id}'))`))
    const vm = z.object({ actual: z.number(), forecast: z.number(), gap: z.number(), target: z.number(),
      costActual: z.number(), costBudget: z.number(), costVariance: z.number(), gross: z.number(), margin: z.number(),
      ytdComparison: z.object({ previous: z.number(), delta: z.number(), rate: z.number() }),
      forecastComparison: z.object({ previous: z.number(), delta: z.number(), rate: z.number() }),
      charts: z.record(z.string(), z.unknown()) }).parse(JSON.parse(json))
    const revenue = parseChartSpec(vm.charts.revenue)
    expect(revenue.kind).toBe('combo')
    if (revenue.kind !== 'combo') throw new Error('收入必须为柱线组合图')
    const actual = revenue.data.series.find(item => item.name === '已结账收入')!
    const forecast = revenue.data.series.find(item => item.name === '12月预测')!
    expect(actual.values.reduce((sum, value) => sum + value, 0)).toBe(vm.actual)
    expect(vm.actual + forecast.values.reduce((sum, value) => sum + value, 0)).toBe(vm.forecast)
    const prior = revenue.data.series.find(item => item.name === '2025年同期')!
    expect(prior.values.slice(0, 11).reduce((sum,value) => sum+value, 0)).toBe(vm.ytdComparison.previous)
    expect(prior.values.reduce((sum,value) => sum+value, 0)).toBe(vm.forecastComparison.previous)
    expect(vm.ytdComparison.delta).toBe(vm.actual-vm.ytdComparison.previous)
    expect(vm.forecastComparison.delta).toBe(vm.forecast-vm.forecastComparison.previous)
    expect(vm.ytdComparison.rate).toBeCloseTo(vm.ytdComparison.delta/vm.ytdComparison.previous*100, 6)
    if (id === 'all') expect(vm.forecastComparison.rate).toBeGreaterThan(0)
    if (id === 'luan') expect(vm.forecastComparison.rate).toBeLessThan(0)
    expect(vm.gap).toBe(Math.max(0, vm.target - vm.forecast))
    expect(vm.actual - vm.costActual).toBeCloseTo(vm.gross, 6)
    expect(vm.costActual - vm.costBudget).toBeCloseTo(vm.costVariance, 6)
    expect(vm.gross / vm.actual * 100).toBeCloseTo(vm.margin, 6)
    const cost = parseChartSpec(vm.charts.cost)
    if (cost.kind !== 'bar') throw new Error('成本必须为预算实际对比图')
    expect(cost.data.series[0]!.values.reduce((sum, value) => sum + value, 0)).toBeCloseTo(vm.costBudget, 6)
    expect(cost.data.series[1]!.values.reduce((sum, value) => sum + value, 0)).toBeCloseTo(vm.costActual, 6)
    expect(cost.data.labels).toEqual(id === 'all' ? ['合肥', '天津', '南昌', '六安'] : ['直接材料', '直接人工', '制造费用', '外协成本'])
    const delivery = parseChartSpec(vm.charts.delivery)
    if (delivery.kind !== 'bar') throw new Error('交付必须为堆叠图')
    expect(delivery.data.series.flatMap(item => item.values).every(value => value >= 0)).toBe(true)
    for (const spec of Object.values(vm.charts)) expect(() => parseChartSpec(spec)).not.toThrow()
  }
  expect(window.eval('window.HangyuOperating.executive.select("unknown")')).toBeNull()
  expect(window.eval('window.HangyuOperating.annual.actual')).toBe(9800)
  const subset = z.object({ actual: z.number(), costActual: z.number(), forecast: z.number(), target: z.number(),
    margin: z.number(), gross: z.number(), ytdComparison: z.object({ previous: z.number() }),
    charts: z.record(z.string(), z.unknown()) }).parse(JSON.parse(String(window.eval(
    'JSON.stringify(window.HangyuOperating.executive.select("all", ["hefei","tianjin","nanchang"]))'))))
  expect(subset.actual).toBe(79200)
  expect(subset.costActual).toBe(64249.9)
  expect(subset.target).toBe(98000)
  expect(subset.forecast).toBe(95600)
  expect(subset.ytdComparison.previous).toBe(76000)
  expect(subset.margin).toBeCloseTo(subset.gross/subset.actual*100)
  for (const spec of Object.values(subset.charts)) expect(JSON.stringify(spec)).not.toContain('六安')
  expect(window.eval('window.HangyuOperating.executive.select("all", [])')).toBeNull()
  expect(window.eval('window.HangyuOperating.executive.select("luan", ["hefei"])')).toBeNull()
})

it('全局指标与风险范围按工厂勾稽，集团级风险始终纳入', async () => {
  const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
  for (const file of ['brain-operating-data.js', 'brain-executive-data.js', 'brain-executive-model.js']) {
    window.eval(await readFile(resolve(root, file), 'utf8'))
  }
  const read = (expression: string): unknown => JSON.parse(String(window.eval(`JSON.stringify(${expression})`)))
  const all = z.object({
    intake: z.number(), backlog: z.number(), receivable: z.number(), inventory: z.number(),
    payables: z.number(), headcount: z.number(), keyGap: z.number(), safety: z.number(),
    top2Share: z.number(), otd: z.number(), supplierOtd: z.number(), quality: z.number(),
    attrition: z.number(), inventoryTurns: z.number(), cashCycle: z.number(),
  }).parse(read('window.HangyuOperating.executive.select("all")'))
  expect(all.intake).toBe(108100)
  expect(all.backlog).toBe(58300)
  expect(all.receivable).toBe(7600)
  expect(all.inventory).toBe(14700)
  expect(all.payables).toBe(16100)
  expect(all.headcount).toBe(2860)
  expect(all.keyGap).toBe(4)
  expect(all.safety).toBe(2)
  expect(all.top2Share).toBe(32)
  expect(all.otd).toBeCloseTo(93.6, 2)
  expect(all.supplierOtd).toBeCloseTo(92.15, 2)
  expect(all.quality).toBeCloseTo(98.2, 6)
  expect(all.attrition).toBeCloseTo(3.53, 2)
  expect(all.inventoryTurns).toBeCloseTo(5.33, 2)
  expect(all.cashCycle).toBeCloseTo(20.6, 1)
  const counts = z.object({
    total: z.number(), high: z.number(), mid: z.number(), low: z.number(), pending: z.number(),
    active: z.number(), mitigated: z.number(), tracking: z.number(), monthNew: z.number(), exposure: z.number(),
  })
  const risk = z.object({
    counts,
    matrix: z.array(z.object({ probability: z.number(), impact: z.number(), count: z.number() })),
    health: z.array(z.unknown()),
    healthScore: z.number(),
    risks: z.array(z.object({ id: z.string(), score: z.number(), probability: z.number(), impact: z.number() })),
  }).parse(read('window.HangyuOperating.executive.riskView("all")'))
  expect(risk.counts).toMatchObject({
    total: 10, high: 2, mid: 7, low: 1, pending: 3,
    active: 3, mitigated: 1, tracking: 3, monthNew: 3, exposure: 9830,
  })
  expect(risk.matrix).toHaveLength(25)
  expect(risk.matrix.reduce((total, cell) => total + cell.count, 0)).toBe(10)
  expect(risk.matrix.find(cell => cell.probability === 4 && cell.impact === 5)?.count).toBe(1)
  expect(risk.health).toHaveLength(6)
  expect(risk.healthScore).toBe(92)
  expect(risk.risks[0]?.id).toBe('supply-luan')
  expect(risk.risks.every(item => item.score === item.probability * item.impact)).toBe(true)
  const luan = z.object({ counts, healthScore: z.number() }).parse(read('window.HangyuOperating.executive.riskView("luan")'))
  expect(luan.counts.total).toBe(8)
  expect(luan.counts.exposure).toBe(9210)
  expect(luan.healthScore).toBe(85)
  const subset = z.object({ counts }).parse(read('window.HangyuOperating.executive.riskView("all", ["hefei","tianjin","nanchang"])'))
  expect(subset.counts).toMatchObject({ total: 8, high: 1, mid: 6, low: 1 })
  expect(window.eval('window.HangyuOperating.executive.riskView("unknown")')).toBeNull()
  expect(window.eval('window.HangyuOperating.executive.riskView("all", [])')).toBeNull()
})

it('市场、项目、财务中心的指标与图表规范可解析', async () => {
  const root = resolve('packages/experimental/yuanshu-hangyu/demo/brain')
  for (const file of ['brain-operating-data.js', 'brain-executive-data.js', 'brain-executive-model.js', 'brain-executive-centers.js']) {
    window.eval(await readFile(resolve(root, file), 'utf8'))
  }
  const decode = (value: string): string => value.replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'")
  const page = (mode: string): string => String(window.eval(
    `window.HangyuExecutiveCenters.${mode}(window.HangyuOperating.executive.select("all"))`))
  for (const [mode, title, minimum] of [['market', '订单转化漏斗', 3], ['project', '项目进度与甘特', 2], ['finance', '分厂财务清单', 3]] as const) {
    const html = page(mode)
    expect(html.match(/class="ceo-metric(?=[ "])/g), mode).toHaveLength(8)
    expect(html).toContain(title)
    if (mode === 'project') expect(html).toContain('HY-025')
    else expect(html).toContain(mode === 'market' ? '增长质量' : '利润质量')
    const specs = [...html.matchAll(/data-chart-spec="([^"]*)"/g)].map(match => parseChartSpec(JSON.parse(decode(match[1]!))))
    expect(specs.length, mode).toBeGreaterThanOrEqual(minimum)
    expect(specs.every(spec => spec.kind === 'bar' || spec.kind === 'combo'), mode).toBe(true)
  }
})
