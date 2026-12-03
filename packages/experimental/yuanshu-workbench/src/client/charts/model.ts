/** 工作台 A2UI 图表的受控数据契约；不接受脚本、接口地址或任意图表配置。 */
import { z } from 'zod'

const name = z.string().trim().min(1).max(80)
const value = z.number().finite()
const positive = value.nonnegative()
const labels = z.array(name).min(1).max(120)
const series = z.array(z.object({ name, values: z.array(value).min(1).max(120) })).min(1).max(12)
const axis = z.object({ labels, series }).refine(data => data.series.every(item => item.values.length === data.labels.length),
  '图表序列长度与横轴不一致')
const items = z.array(z.object({ name, value: positive })).min(1).max(120)
const treeItem = z.object({ name, value: positive.optional(),
  children: z.array(z.object({ name, value: positive.optional() })).max(100).optional() })

/** 12 类图表共用的固定目录数据格式。 */
export const chartSpecSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('line'), title: name, unit: name.optional(), data: axis }),
  z.object({ kind: z.literal('bar'), title: name, unit: name.optional(), stacked: z.boolean(), data: axis }),
  z.object({ kind: z.literal('area'), title: name, unit: name.optional(), data: axis }),
  z.object({ kind: z.literal('combo'), title: name, unit: name.optional(), data: axis,
    lineSeries: z.array(name).max(12) }),
  z.object({ kind: z.literal('donut'), title: name, unit: name.optional(), items }),
  z.object({ kind: z.literal('heatmap'), title: name, unit: name.optional(), xLabels: labels,
    yLabels: labels, cells: z.array(z.object({
      x: z.number().int().nonnegative(), y: z.number().int().nonnegative(), value,
    })).min(1).max(2000) }),
  z.object({ kind: z.literal('scatter'), title: name, unit: name.optional(), bubble: z.boolean(),
    points: z.array(z.object({ name, x: value, y: value, size: positive.optional() })).min(1).max(1000) }),
  z.object({ kind: z.literal('waterfall'), title: name, unit: name.optional(), labels,
    values: z.array(value).min(1).max(120) }),
  z.object({ kind: z.literal('funnel'), title: name, unit: name.optional(), items }),
  z.object({ kind: z.literal('treemap'), title: name, unit: name.optional(), items: z.array(treeItem).min(1).max(100) }),
  z.object({ kind: z.literal('gantt'), title: name, unit: name.optional(), tasks: z.array(z.object({
    name, start: z.string().date(), end: z.string().date(), group: name.optional(),
  })).min(1).max(200) }),
  z.object({ kind: z.literal('sankey'), title: name, unit: name.optional(), nodes: z.array(z.object({ name })).min(2).max(100),
    links: z.array(z.object({ source: name, target: name, value: positive })).min(1).max(500) }),
])

export type ChartSpec = z.infer<typeof chartSpecSchema>

/** 校验数据及跨字段约束，拒绝空图、错位坐标和不存在的引用。 */
export function parseChartSpec(input: unknown): ChartSpec {
  const spec = chartSpecSchema.parse(input)
  if (spec.kind === 'heatmap' && spec.cells.some(cell => cell.x >= spec.xLabels.length || cell.y >= spec.yLabels.length)) {
    throw new Error('热力图坐标超出标签范围')
  }
  if (spec.kind === 'waterfall' && spec.labels.length !== spec.values.length) throw new Error('瀑布图数据长度不一致')
  if (spec.kind === 'combo' && spec.lineSeries.some(item => !spec.data.series.some(series => series.name === item))) {
    throw new Error('组合图折线序列不存在')
  }
  if (spec.kind === 'gantt' && spec.tasks.some(task => task.start > task.end)) throw new Error('甘特图结束日期早于开始日期')
  if (spec.kind === 'sankey') {
    const names = new Set(spec.nodes.map(node => node.name))
    if (spec.links.some(link => !names.has(link.source) || !names.has(link.target))) throw new Error('桑基图节点引用不存在')
  }
  return spec
}
