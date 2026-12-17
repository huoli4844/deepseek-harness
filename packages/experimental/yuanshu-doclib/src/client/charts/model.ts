/** 工作台 A2UI 图表的受控数据契约；不接受脚本、接口地址或任意图表配置。 */
import { z } from 'zod'

const name = z.string().trim().min(1).max(80)
const value = z.number().finite()
const positive = value.nonnegative()
const scheduleTime = z.union([z.string().date(), z.string().datetime({ offset: true })])
const labels = z.array(name).min(1).max(120)
const series = z.array(z.object({ name, values: z.array(value).min(1).max(120) })).min(1).max(12)
const axis = z.object({ labels, series }).refine(data => data.series.every(item => item.values.length === data.labels.length),
  '图表序列长度与横轴不一致')
const items = z.array(z.object({ name, value: positive })).min(1).max(120)
const treeItem = z.object({ name, value: positive.optional(),
  children: z.array(z.object({ name, value: positive.optional() })).max(100).optional() })

/** 12 类图表共用的固定目录数据格式。 */
export const chartSpecSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('cost-strip'), title: name, unit: name.optional(), items: items.max(12) }),
  z.object({ kind: z.literal('capacity-weeks'), title: name, weeks: labels.max(12), compact: z.boolean().optional(),
    rows: z.array(z.object({ name, capacity: positive.positive(),
      baseline: z.array(positive).min(1).max(12), inserted: z.array(positive).min(1).max(12) })).min(1).max(12) }),
  z.object({ kind: z.literal('waveform'), title: name, motion: z.boolean(),
    channels: z.array(z.object({ key: name, label: name, load: z.number().min(0).max(100),
      values: z.array(value).min(16).max(120) })).min(1).max(12) }),
  z.object({ kind: z.literal('agent-network'), title: name, motion: z.boolean(),
    layout: z.enum(['neural', 'radial']).optional(), autoRotate: z.boolean().optional(),
    showLabels: z.boolean().optional(),
    pulse: z.number().nonnegative().optional(),
    nodes: z.array(z.object({ key: name, label: name, caption: name, x: value, y: value,
      category: z.string().optional(), status: z.string().max(80).optional(), hidden: z.boolean().optional(),
      labelVisible: z.boolean().optional(), highlighted: z.boolean().optional(),
      severity: z.enum(['normal', 'warning', 'critical']).optional(),
      z: value.optional(), role: z.enum(['brain', 'agent', 'input', 'activity', 'decision', 'output']).optional(),
      selected: z.boolean(), active: z.boolean(), waiting: z.boolean() })).min(1).max(300),
    edges: z.array(z.object({ source: name, target: name, label: name, active: z.boolean(),
      hidden: z.boolean().optional(), highlighted: z.boolean().optional(), completed: z.boolean().optional() })).max(900),
    clusters: z.array(z.object({ key: name, label: name, count: z.number().int().nonnegative().optional(), x: value, y: value, z: value,
      radius: z.number().positive() })).max(16).optional(),
    routes: z.array(z.object({ key: name, source: name, target: name,
      inboundLabel: name.optional(), outboundLabel: name.optional() })).max(12).optional() }),
  z.object({ kind: z.literal('line'), title: name, unit: name.optional(), compact: z.boolean().optional(), data: axis }),
  z.object({ kind: z.literal('bar'), title: name, unit: name.optional(), stacked: z.boolean(), compact: z.boolean().optional(), data: axis }),
  z.object({ kind: z.literal('area'), title: name, unit: name.optional(), compact: z.boolean().optional(), data: axis }),
  z.object({ kind: z.literal('combo'), title: name, unit: name.optional(), data: axis,
    lineSeries: z.array(name).max(12), compact: z.boolean().optional(), micro: z.boolean().optional(),
    filled: z.boolean().optional(), live: z.boolean().optional() }),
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
    name, start: scheduleTime, end: scheduleTime, group: name.optional(), lane: name.optional(),
    focused: z.boolean().optional(), selected: z.boolean().optional(),
    tone: z.enum(['normal', 'warning', 'planned']).optional(),
  })).min(1).max(200) }),
  z.object({ kind: z.literal('sankey'), title: name, unit: name.optional(), nodes: z.array(z.object({ name })).min(2).max(100),
    links: z.array(z.object({ source: name, target: name, value: positive })).min(1).max(500) }),
  z.object({ kind: z.literal('business-flow'), title: name, zoom: z.number().min(0.3).max(2),
    render: z.enum(['canvas', 'svg']).optional(),
    nodes: z.array(z.object({ key: name, label: name, caption: z.string().max(160).optional(),
      icon: z.string().max(80).optional(), x: value, y: value, selected: z.boolean() })).min(1).max(300),
    edges: z.array(z.object({ key: name, source: name, target: name, label: z.string().max(160).optional(),
      condition: z.string().max(300).optional(), showLabel: z.boolean().optional(),
      highlight: z.boolean().optional() })).max(800) }),
])

const ontologyGraphSchema = z.object({ kind: z.literal('ontology-graph'), title: name, zoom: z.number().min(0.5).max(5),
  showLabels: z.boolean(), mode: z.enum(['flat', '3d']).optional(), autoRotate: z.boolean().optional(),
  nodes: z.array(z.object({ id: z.number().int().nonnegative(), label: z.string().min(1).max(512),
    category: z.enum(['process', 'object', 'state']), x: value, y: value,
    active: z.boolean() })).min(1).max(3000),
  edges: z.array(z.object({ source: z.number().int().nonnegative(), target: z.number().int().nonnegative(),
    label: z.string().min(1).max(512), active: z.boolean() })).max(10000) })

const internalChartSpecSchema = z.union([chartSpecSchema, ontologyGraphSchema])

/** 共享容器支持业务图表和本地加载的企业本体图谱。 */
export type ChartSpec = z.infer<typeof internalChartSpecSchema>

/** 校验数据及跨字段约束，拒绝空图、错位坐标和不存在的引用。 */
export function parseChartSpec(input: unknown): ChartSpec {
  const spec = internalChartSpecSchema.parse(input)
  if (spec.kind === 'capacity-weeks' && spec.rows.some(row => row.baseline.length !== spec.weeks.length
    || row.inserted.length !== spec.weeks.length
    || row.baseline.some((base, index) => base + (row.inserted[index] ?? 0) > row.capacity + 0.001))) {
    throw new Error('周产能数组长度不一致或排产超过产能')
  }
  if (spec.kind === 'agent-network') {
    const keys = new Set(spec.nodes.map(node => node.key))
    if (keys.size !== spec.nodes.length || spec.edges.some(edge => !keys.has(edge.source) || !keys.has(edge.target))) {
      throw new Error('智能体协同图节点重复或连线引用不存在')
    }
    if (spec.routes?.some(route => [route.source, route.target, `port-${route.source}`, `port-${route.target}`].some(key => !keys.has(key)))) {
      throw new Error('信息汇入和分发路径缺少端口')
    }
  }
  if (spec.kind === 'heatmap' && spec.cells.some(cell => cell.x >= spec.xLabels.length || cell.y >= spec.yLabels.length)) {
    throw new Error('热力图坐标超出标签范围')
  }
  if (spec.kind === 'waterfall' && spec.labels.length !== spec.values.length) throw new Error('瀑布图数据长度不一致')
  if (spec.kind === 'combo' && spec.lineSeries.some(item => !spec.data.series.some(series => series.name === item))) {
    throw new Error('组合图折线序列不存在')
  }
  if (spec.kind === 'gantt' && spec.tasks.some(task => Date.parse(task.start) > Date.parse(task.end))) {
    throw new Error('甘特图结束日期早于开始日期')
  }
  if (spec.kind === 'sankey') {
    const names = new Set(spec.nodes.map(node => node.name))
    if (spec.links.some(link => !names.has(link.source) || !names.has(link.target))) throw new Error('桑基图节点引用不存在')
  }
  if (spec.kind === 'ontology-graph') {
    const ids = new Set(spec.nodes.map(node => node.id))
    if (ids.size !== spec.nodes.length || spec.edges.some(edge => !ids.has(edge.source) || !ids.has(edge.target))) {
      throw new Error('本体图谱节点重复或关系引用不存在')
    }
  }
  if (spec.kind === 'business-flow') {
    const keys = new Set(spec.nodes.map(node => node.key))
    if (spec.edges.some(edge => !keys.has(edge.source) || !keys.has(edge.target))) {
      throw new Error('图谱关系引用不存在的节点')
    }
  }
  return spec
}
