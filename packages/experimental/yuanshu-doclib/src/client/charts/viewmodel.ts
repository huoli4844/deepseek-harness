/** 将受控图表数据转换为 ECharts 选项；只处理已校验的业务汇总。 */
import type { EChartsCoreOption } from 'echarts/core'
import type { ChartSpec } from './model.ts'
import { ontologyGraphOptions } from './ontology-graph.ts'
import { agentNetworkOptions } from './agent-network.ts'
import { waveformOptions } from './waveform.ts'
import { costStripOptions, capacityWeeksOptions } from './planning.ts'

const FLOW_CARD = 'path://M14 0 H286 Q300 0 300 14 V74 Q300 88 286 88 H14 Q0 88 0 74 V14 Q0 0 14 0 Z'

/** 图谱卡片使用的工作台主题色。 */
export interface FlowColors {
  readonly surface: string
  readonly ink: string
  readonly muted: string
  readonly border: string
  readonly line: string
  readonly iconFill: string
}

const DEFAULT_FLOW_COLORS: FlowColors = {
  surface: '#ffffff', ink: '#1e2c43', muted: '#64758d',
  border: '#d9e0e9', line: '#8d9baa', iconFill: '#edf3ff',
}

function flowIcon(name: string | undefined): string {
  const icons: Readonly<Record<string, string>> = {
    'file-add': '＋', 'file-copy': '▤', flowchart: '◇', database: '▥',
    warehouse: '⇩', location: '⌖', send: '➤', check: '✓',
    'check-circle': '✓', document: '▤', box: '⬡', user: '♙',
  }
  return icons[name ?? ''] ?? '▤'
}

function flowText(value: string, max = 80): string {
  const clean = value.replaceAll(/[{}\r\n]/gu, ' ').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

function axisOption(spec: Extract<ChartSpec, { data: unknown }>, palette: readonly string[],
  theme?: Partial<FlowColors>): EChartsCoreOption {
  const stacked = spec.kind === 'bar' && spec.stacked
  const compact = 'compact' in spec && spec.compact
  const micro = spec.kind === 'combo' && spec.micro
  const live = spec.kind === 'combo' && spec.live
  const filled = spec.kind === 'combo' && spec.filled
  return {
    animation: !live,
    grid: { left: micro ? 2 : compact ? 5 : 52, right: micro ? 3 : compact ? 8 : 28,
      top: micro ? 20 : compact ? 34 : 30, bottom: micro ? 2 : compact ? 4 : 48, containLabel: !micro },
    tooltip: { trigger: 'axis', axisPointer: { type: 'cross' }, confine: true,
      backgroundColor: theme?.surface, textStyle: { color: theme?.ink } },
    legend: { top: 0, type: 'scroll', textStyle: { color: theme?.muted, fontSize: compact ? 10 : 12 }, itemWidth: compact ? 14 : 25, itemHeight: compact ? 8 : 14 },
    xAxis: { type: 'category', show: !micro, data: spec.data.labels, axisLine: { lineStyle: { color: theme?.border } }, axisLabel: { color: theme?.muted, fontSize: compact ? 10 : 12, rotate: !compact && spec.data.labels.length > 8 ? 35 : 0,
      ...(compact ? { width: 76, overflow: 'truncate' as const, hideOverlap: true } : {}) } },
    yAxis: { type: 'value', show: !micro, name: compact ? undefined : spec.unit, splitNumber: compact ? 3 : 5, axisLabel: { color: theme?.muted, fontSize: compact ? 10 : 12 }, splitLine: { lineStyle: { color: theme?.border } }, nameTextStyle: { color: theme?.muted } },
    series: spec.data.series.map((item, index) => {
      const type = spec.kind === 'combo' ? (spec.lineSeries.includes(item.name) ? 'line' : 'bar')
        : spec.kind === 'bar' ? 'bar' : 'line'
      const color = palette[index % palette.length]
      return {
        name: item.name, data: item.values, type,
        barMaxWidth: compact ? 32 : undefined,
        stack: stacked || spec.kind === 'area' ? 'total' : undefined,
        areaStyle: spec.kind === 'area' ? {} : filled ? { color, opacity: 0.14 } : undefined,
        smooth: type === 'line', color,
        ...(type === 'line' ? { lineStyle: { color, width: 2 }, itemStyle: { color },
          emphasis: { focus: 'none', lineStyle: { color, width: 2 }, itemStyle: { color } },
          showSymbol: !micro && !live, z: 3 } : {}),
      }
    }),
  }
}

function waterfall(spec: Extract<ChartSpec, { kind: 'waterfall' }>, palette: readonly string[]): EChartsCoreOption {
  let total = 0
  const offsets: number[] = [], rises: number[] = [], falls: number[] = []
  for (const change of spec.values) {
    const next = total + change
    offsets.push(Math.min(total, next))
    rises.push(change > 0 ? change : 0)
    falls.push(change < 0 ? -change : 0)
    total = next
  }
  return { grid: { left: 52, right: 24, top: 24, bottom: 48, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, confine: true },
    xAxis: { type: 'category', data: spec.labels, axisLabel: { rotate: spec.labels.length > 8 ? 35 : 0 } },
    yAxis: { type: 'value', name: spec.unit },
    series: [
      { type: 'bar', stack: 'total', data: offsets, itemStyle: { color: 'transparent' }, silent: true },
      { name: `${spec.title} +`, type: 'bar', stack: 'total', data: rises, itemStyle: { color: palette[1] } },
      { name: `${spec.title} −`, type: 'bar', stack: 'total', data: falls, itemStyle: { color: palette[4] } },
    ] }
}

function gantt(spec: Extract<ChartSpec, { kind: 'gantt' }>, palette: readonly string[], theme?: Partial<FlowColors>): EChartsCoreOption {
  const starts = spec.tasks.map(task => Date.parse(task.start.length === 10 ? `${task.start}T00:00:00+08:00` : task.start))
  const ends = spec.tasks.map(task => Date.parse(task.end.length === 10 ? `${task.end}T00:00:00+08:00` : task.end)
    + (task.end.length === 10 ? 86_400_000 : 0))
  const lanes = [...new Set(spec.tasks.map(task => task.lane ?? task.name))]
  const hasFocus = spec.tasks.some(task => task.focused)
  const hourly = Math.max(...ends) - Math.min(...starts) <= 86_400_000
  const dateFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', ...(hourly
    ? { hour: '2-digit', minute: '2-digit', hour12: false } : { month: '2-digit', day: '2-digit' }) })
  return { grid: { left: 110, right: 14, top: 13, bottom: 27, containLabel: false },
    tooltip: { trigger: 'item', confine: true, backgroundColor: theme?.surface, textStyle: { color: theme?.ink },
      formatter: (params: { dataIndex: number }) => {
        const task = spec.tasks[params.dataIndex]
        return task ? task.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        + `<br/>${task.start} — ${task.end}` + (task.group ? `<br/>${task.group.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}` : '') : ''
      } },
    xAxis: { type: 'time', min: Math.min(...starts), max: Math.max(...ends), minInterval: hourly ? 3_600_000 : 86_400_000,
      axisLabel: { formatter: (value: number) => dateFormat.format(value), color: theme?.muted, fontSize: 10 },
      axisLine: { lineStyle: { color: theme?.border } }, splitLine: { show: true, lineStyle: { color: theme?.border } } },
    yAxis: { type: 'category', data: lanes, inverse: true,
      axisLabel: { color: theme?.muted, fontSize: 10, width: 99, overflow: 'truncate' }, axisLine: { lineStyle: { color: theme?.border } } },
    series: [{ type: 'custom', data: spec.tasks.map((task, index) => [lanes.indexOf(task.lane ?? task.name), starts[index], ends[index]]),
      renderItem: (params: { coordSys: { x: number; y: number; width: number; height: number }; dataIndex: number },
        api: { value: (index: number) => number; coord: (point: number[]) => number[]; size: (point: number[]) => number[] }) => {
        const start = api.coord([api.value(1), api.value(0)])
        const end = api.coord([api.value(2), api.value(0)])
        const height = Math.min(24, (api.size([0, 1])[1] ?? 24) * 0.6)
        const startX = start[0] ?? 0, endX = end[0] ?? 0, startY = start[1] ?? 0
        const task = spec.tasks[params.dataIndex]
        return { type: 'rect', shape: { x: Math.max(startX, params.coordSys.x), y: startY - height / 2,
          width: Math.max(1, Math.min(endX, params.coordSys.x + params.coordSys.width) - Math.max(startX, params.coordSys.x)),
          height }, style: { fill: palette[spec.tasks[params.dataIndex]?.tone === 'warning' ? 2
          : spec.tasks[params.dataIndex]?.tone === 'normal' ? 1
            : spec.tasks[params.dataIndex]?.tone === 'planned' ? 0 : params.dataIndex % palette.length],
        opacity: hasFocus && !task?.focused ? 0.35 : 1,
        stroke: task?.selected ? theme?.ink ?? palette[0] : task?.focused ? palette[0] : undefined,
        lineWidth: task?.selected ? 2.5 : task?.focused ? 1 : 0 },
        z2: task?.selected ? 3 : task?.focused ? 2 : 1 }
      } }],
  }
}

/** 构造固定图表选项；调用前先运行 parseChartSpec。 */
export function chartOptions(spec: ChartSpec, palette: readonly string[], theme?: Partial<FlowColors>): EChartsCoreOption {
  if (spec.kind === 'ontology-graph') return ontologyGraphOptions(spec, palette, { ...DEFAULT_FLOW_COLORS, ...theme })
  if (spec.kind === 'waveform') return waveformOptions(spec, palette, theme)
  if (spec.kind === 'agent-network') return agentNetworkOptions(spec, palette, theme)
  if (spec.kind === 'business-flow') {
    const flow = { ...DEFAULT_FLOW_COLORS, ...theme }
    const scale = Math.min(1, spec.zoom)
    const xs = spec.nodes.map(node => node.x)
    const ys = spec.nodes.map(node => node.y)
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    return {
      animation: false,
      tooltip: { trigger: 'item', confine: true, formatter: (params: { dataType?: string; dataIndex?: number }) => {
        const value = params.dataType === 'edge' ? spec.edges[params.dataIndex ?? -1] : spec.nodes[params.dataIndex ?? -1]
        const detail = value && 'caption' in value ? value.caption : value && 'condition' in value ? value.condition : ''
        return String(value && 'label' in value ? value.label : '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
        + (detail ? `<br/>${detail.replaceAll('&', '&amp;').replaceAll('<', '&lt;')}` : '')
      } },
      // ECharts 默认会按节点包围盒缩放居中；把视图区与节点坐标范围对齐，保持布局给定的像素位置。
      series: [{ type: 'graph', layout: 'none', left: minX, top: minY,
        width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY), preserveAspect: false,
        roam: false, draggable: true, zoom: spec.zoom, nodeScaleRatio: 0,
        edgeSymbol: ['none', 'arrow'], edgeSymbolSize: [0, 8],
        lineStyle: { color: flow.line, width: 1.5, opacity: 1, curveness: 0.03 },
        emphasis: { focus: 'adjacency', itemStyle: { borderColor: palette[0], borderWidth: 2.5 } },
        label: { show: true, position: 'inside', align: 'left', offset: [-103 * scale, 0], width: 206 * scale,
          formatter: (item: { data: { title: string; caption?: string; icon?: string } }) =>
            `{icon|${flowIcon(item.data.icon)}}{space| }{title|${flowText(item.data.title, 9)}}\n`
          + `{indent| }{caption|${flowText(item.data.caption ?? '', 12)}}`,
          rich: {
            icon: { width: 34 * scale, height: 34 * scale, align: 'center', verticalAlign: 'middle',
              backgroundColor: flow.iconFill, borderRadius: 7 * scale, color: palette[0], fontSize: 17 * scale },
            space: { width: 9 * scale }, indent: { width: 68 * scale },
            title: { fontSize: 13 * scale, fontWeight: 'bold',
              color: flow.ink, lineHeight: 19 * scale },
            caption: { fontSize: 11 * scale, color: flow.muted, lineHeight: 16 * scale },
          } },
        edgeLabel: { show: false, position: 'middle', formatter: (item: { data: { title?: string; showLabel?: boolean } }) =>
          item.data.showLabel ? flowText(item.data.title ?? '') : '',
        fontSize: 11 * scale, opacity: 1, fontWeight: 'bold', color: flow.ink, backgroundColor: flow.surface,
        borderColor: flow.border, borderWidth: 1, padding: [3 * scale, 6 * scale], borderRadius: 5 * scale },
        data: spec.nodes.map(node => ({ id: node.key, name: node.key, title: node.label,
          caption: node.caption, icon: node.icon, x: node.x, y: node.y,
          symbol: FLOW_CARD, symbolSize: [220 * scale / spec.zoom, 68 * scale / spec.zoom],
          itemStyle: { color: flow.surface, borderColor: node.selected ? palette[0] : flow.border,
            borderWidth: node.selected ? 2 : 1, shadowBlur: 10, shadowColor: 'rgba(29,46,76,.10)',
            shadowOffsetY: 3 } })),
        links: spec.edges.map(edge => ({ id: edge.key, source: edge.source, target: edge.target,
          title: edge.label, showLabel: edge.showLabel, label: { show: edge.showLabel,
            color: flow.ink, backgroundColor: flow.surface, borderColor: flow.border, opacity: 1 } })) }],
    }
  }
  if (spec.kind === 'cost-strip') return costStripOptions(spec, palette, theme)
  if (spec.kind === 'capacity-weeks') return capacityWeeksOptions(spec, palette, theme)
  if (spec.kind === 'line' || spec.kind === 'bar' || spec.kind === 'area' || spec.kind === 'combo') return axisOption(spec, palette, theme)
  if (spec.kind === 'waterfall') return waterfall(spec, palette)
  if (spec.kind === 'gantt') return gantt(spec, palette, theme)
  if (spec.kind === 'donut') return { tooltip: { trigger: 'item', confine: true }, legend: { type: 'scroll', bottom: 0 },
    series: [{ type: 'pie', radius: ['48%', '72%'], center: ['50%', '45%'], data: spec.items,
      label: { show: false }, labelLine: { show: false } }] }
  if (spec.kind === 'funnel') return { tooltip: { trigger: 'item', confine: true },
    series: [{ type: 'funnel', top: 12, bottom: 12, left: '15%', width: '70%', sort: 'descending', data: spec.items }] }
  if (spec.kind === 'treemap') return { tooltip: { trigger: 'item', confine: true },
    series: [{ type: 'treemap', roam: false, data: spec.items }] }
  if (spec.kind === 'sankey') return { tooltip: { trigger: 'item', confine: true },
    series: [{ type: 'sankey', left: 18, right: 18, data: spec.nodes, links: spec.links, emphasis: { focus: 'adjacency' } }] }
  if (spec.kind === 'heatmap') return { grid: { left: 72, right: 36, top: 20, bottom: 58, containLabel: true },
    tooltip: { trigger: 'item', confine: true }, xAxis: { type: 'category', data: spec.xLabels },
    yAxis: { type: 'category', data: spec.yLabels }, visualMap: { min: Math.min(...spec.cells.map(cell => cell.value)),
      max: Math.max(...spec.cells.map(cell => cell.value)), calculable: true, orient: 'horizontal', bottom: 0,
      inRange: { color: [palette[0], palette[1]] } },
    series: [{ type: 'heatmap', data: spec.cells.map(cell => [cell.x, cell.y, cell.value]) }] }
  return { grid: { left: 48, right: 30, top: 22, bottom: 42, containLabel: true },
    tooltip: { trigger: 'item', confine: true }, xAxis: { type: 'value' }, yAxis: { type: 'value' },
    series: [{ type: 'scatter', data: spec.points.map(point => ({ name: point.name, value: [point.x, point.y, point.size ?? 1] })),
      symbolSize: spec.bubble ? (point: number[]) => Math.max(5, Math.min(60, point[2] ?? 5)) : 9 }] }
}
