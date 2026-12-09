// @vitest-environment jsdom
/** 经营演示投影勾稽：收入不混入产值，月份与工厂合计一致，风险不重复计算；不依赖生产接口。 */
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { z } from 'zod'
import { parseChartSpec } from '../../yuanshu-workbench/src/client/charts/model.ts'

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
