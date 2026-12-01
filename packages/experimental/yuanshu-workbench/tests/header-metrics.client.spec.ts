/** 顶栏按岗位切换业务指标，并隔离演示与线上数据。 */
import { expect, it } from 'vitest'
import { roleFixtures, roleIds } from '../src/client/core/fixtures.ts'
import { buildAllDemoHeaderMetrics, buildCeoFinanceMetrics, buildHeaderMetrics, buildLiveHeaderMetrics } from '../src/client/modules/header-metrics/viewmodel.ts'

it('CEO 财务指标以可访问项目汇总为准，缺少收款口径时现金流留空', () => {
  const metrics = buildCeoFinanceMetrics({ projectCount: 2, activeProjects: 1, completedProjects: 1,
    budgetTotal: 1_500_000, contractAmount: 1_200_000,
    actualCost: 500_000, grossMargin: 700_000, paidTotal: 250_000, grossMarginRate: 58.333 })
  expect(metrics.map(item => item.value)).toEqual(['1', '1', '¥150万', '¥120万', '¥50万', '¥70万', '58.3%', '¥25万', undefined])
  expect(metrics[8]?.statusKey).toBe('header.finance.cashPending')
  expect(buildCeoFinanceMetrics(undefined).every(item => item.value === undefined)).toBe(true)
})

it('线上顶栏采用岗位简报实际名称和数值，不生成无来源的趋势', () => {
  const metrics = buildLiveHeaderMetrics([{ label: '待办事项', value: 7, position: '采购' },
    { label: '风险事项', value: 0 }])
  expect(metrics).toEqual([
    { label: '待办事项', group: '采购', value: '7', change: undefined, statusKey: 'header.metric.source' },
    { label: '风险事项', value: '0', change: undefined, statusKey: 'header.metric.source' },
  ])
  expect(buildLiveHeaderMetrics(Array.from({ length: 6 }, (_, value) => ({ label: `指标${value}`, value })))).toHaveLength(6)
})

it('全局预览包含所有岗位指标，不受当前选择的岗位限制', () => {
  const metrics = buildAllDemoHeaderMetrics()
  expect(metrics).toHaveLength(roleIds.length * 4)
  expect(metrics.map(metric => metric.groupKey)).toContain('role.hr')
  expect(metrics.map(metric => metric.groupKey)).toContain('role.procurement')
})

it('每个岗位都有四项不同业务指标，首项比较已有六周序列', () => {
  for (const role of roleIds) {
    const metrics = buildHeaderMetrics(role, roleFixtures[role], false)
    expect(metrics.map(metric => metric.labelKey)).toEqual([1, 2, 3, 4].map(number => `${role}.metric${number}`))
    expect(metrics.map(metric => metric.value)).toEqual(roleFixtures[role].metrics)
    expect(metrics[0]?.change?.points).toBeDefined()
    expect(metrics.slice(1).every(metric => metric.change === undefined && metric.statusKey === 'header.metric.demo')).toBe(true)
  }
})

it('线上模式不展示任何岗位演示值或演示变化', () => {
  for (const role of roleIds) {
    const metrics = buildHeaderMetrics(role, roleFixtures[role], true)
    expect(metrics.every(metric => metric.value === undefined && metric.change === undefined
      && metric.statusKey === 'header.metric.pending')).toBe(true)
  }
})
