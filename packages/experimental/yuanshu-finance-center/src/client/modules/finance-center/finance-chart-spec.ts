/** 财务图表规格转换：把已校验的财务分析数据映射为受控 ChartSpec。 */
import type { ChartSpec } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceAnalysisChart, FinanceAnalysisDistribution } from './finance-analysis-model.ts'

/**
 * 财务分析趋势图规格；数据未就绪时返回 undefined。
 * @param chart - 财务分析趋势模型。
 * @returns 受控图表规格或空。
 */
export function financeAnalysisChartSpec(chart: FinanceAnalysisChart): ChartSpec | undefined {
  if (chart.state !== 'ready' || chart.labels.length === 0 || chart.series.length === 0) return undefined
  const data = { labels: [...chart.labels], series: chart.series.map(item => ({ name: item.name, values: [...item.values] })) }
  if (chart.kind === 'bar') {
    return { kind: 'bar', title: chart.title, unit: chart.unit, stacked: false, compact: true, data }
  }
  return { kind: 'combo', title: chart.title, unit: chart.unit, compact: true,
    lineSeries: data.series.map(item => item.name), data }
}

/**
 * 财务分布环形图规格；数据未就绪或分组为空时返回 undefined。
 * @param item - 财务分析分布模型。
 * @returns 受控图表规格或空。
 */
export function financeAnalysisDonutSpec(item: FinanceAnalysisDistribution): ChartSpec | undefined {
  if (item.state !== 'ready' || item.groups.length === 0) return undefined
  return { kind: 'donut', title: item.title, unit: item.unit,
    items: item.groups.map(group => ({ name: group.label, value: group.count })) }
}
