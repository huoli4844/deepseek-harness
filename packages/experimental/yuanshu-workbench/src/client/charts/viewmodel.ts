/** 将受控图表数据转换为 ECharts 选项；只处理已校验的业务汇总。 */
import type { EChartsCoreOption } from 'echarts/core'
import type { ChartSpec } from './model.ts'

function axisOption(spec: Extract<ChartSpec, { data: unknown }>, palette: readonly string[]): EChartsCoreOption {
  const stacked = spec.kind === 'bar' && spec.stacked
  return {
    grid: { left: 52, right: 28, top: 30, bottom: 48, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'cross' }, confine: true },
    legend: { top: 0, type: 'scroll' },
    xAxis: { type: 'category', data: spec.data.labels, axisLabel: { rotate: spec.data.labels.length > 8 ? 35 : 0 } },
    yAxis: { type: 'value', name: spec.unit },
    series: spec.data.series.map((item, index) => {
      const type = spec.kind === 'combo' ? (spec.lineSeries.includes(item.name) ? 'line' : 'bar')
        : spec.kind === 'bar' ? 'bar' : 'line'
      const color = palette[index % palette.length]
      return {
        name: item.name, data: item.values, type,
        stack: stacked || spec.kind === 'area' ? 'total' : undefined,
        areaStyle: spec.kind === 'area' ? {} : undefined,
        smooth: type === 'line', color,
        ...(type === 'line' ? { lineStyle: { color, width: 2 }, itemStyle: { color },
          emphasis: { focus: 'none', lineStyle: { color, width: 2 }, itemStyle: { color } },
          showSymbol: true, z: 3 } : {}),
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

function gantt(spec: Extract<ChartSpec, { kind: 'gantt' }>, palette: readonly string[]): EChartsCoreOption {
  const starts = spec.tasks.map(task => Date.parse(`${task.start}T00:00:00Z`))
  const ends = spec.tasks.map(task => Date.parse(`${task.end}T00:00:00Z`) + 86_400_000)
  return { grid: { left: 110, right: 30, top: 22, bottom: 42, containLabel: false },
    tooltip: { trigger: 'item', confine: true, formatter: (params: { dataIndex: number }) => {
      const task = spec.tasks[params.dataIndex]
      return task ? task.name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
        + `<br/>${task.start} — ${task.end}` : ''
    } },
    xAxis: { type: 'time', min: Math.min(...starts), max: Math.max(...ends) },
    yAxis: { type: 'category', data: spec.tasks.map(task => task.name), inverse: true },
    series: [{ type: 'custom', data: spec.tasks.map((_, index) => [index, starts[index], ends[index]]),
      renderItem: (params: { coordSys: { x: number; y: number; width: number; height: number }; dataIndex: number },
        api: { value: (index: number) => number; coord: (point: number[]) => number[]; size: (point: number[]) => number[] }) => {
        const start = api.coord([api.value(1), api.value(0)])
        const end = api.coord([api.value(2), api.value(0)])
        const height = Math.min(24, (api.size([0, 1])[1] ?? 24) * 0.6)
        const startX = start[0] ?? 0, endX = end[0] ?? 0, startY = start[1] ?? 0
        return { type: 'rect', shape: { x: Math.max(startX, params.coordSys.x), y: startY - height / 2,
          width: Math.max(1, Math.min(endX, params.coordSys.x + params.coordSys.width) - Math.max(startX, params.coordSys.x)),
          height }, style: { fill: palette[params.dataIndex % palette.length] } }
      } }],
  }
}

/** 构造固定图表选项；调用前先运行 parseChartSpec。 */
export function chartOptions(spec: ChartSpec, palette: readonly string[]): EChartsCoreOption {
  if (spec.kind === 'line' || spec.kind === 'bar' || spec.kind === 'area' || spec.kind === 'combo') return axisOption(spec, palette)
  if (spec.kind === 'waterfall') return waterfall(spec, palette)
  if (spec.kind === 'gantt') return gantt(spec, palette)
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
