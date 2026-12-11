/** 成本构成条与周产能格的共享图形投影；消费受控数值，不计算业务排期、不读取接口。 */
import type { EChartsCoreOption } from 'echarts/core'
import type { ChartSpec } from './model.ts'

/** 十一项成本在同一横条中累计，宽度严格对应金额占比。 */
export function costStripOptions(spec: Extract<ChartSpec, { kind: 'cost-strip' }>, palette: readonly string[],
  theme?: { readonly surface?: string; readonly ink?: string }): EChartsCoreOption {
  return { animation: false, grid: { left: 0, right: 0, top: 3, bottom: 3 },
    tooltip: { trigger: 'item', confine: true, backgroundColor: theme?.surface, textStyle: { color: theme?.ink },
      valueFormatter: (value: unknown) => `${Number(value).toFixed(2)} ${spec.unit ?? ''}` },
    xAxis: { type: 'value', show: false, max: spec.items.reduce((sum, item) => sum + item.value, 0) || 1 },
    yAxis: { type: 'category', data: [spec.title], show: false },
    series: spec.items.map((item, index) => ({ name: item.name, type: 'bar', stack: 'cost', barWidth: 16,
      data: [item.value], itemStyle: { color: palette[index % palette.length], borderWidth: 0.5,
        borderColor: theme?.surface }, emphasis: { focus: 'series' } })) }
}

/** 每周格保留在手占用与本单新增量，文字显示占用比例，避免只用颜色表达状态。 */
export function capacityWeeksOptions(spec: Extract<ChartSpec, { kind: 'capacity-weeks' }>, palette: readonly string[],
  theme?: { readonly surface?: string; readonly ink?: string; readonly muted?: string; readonly border?: string }): EChartsCoreOption {
  const cells = spec.rows.flatMap((row, y) => row.baseline.map((base, x) => [x, y, base / row.capacity,
    (row.inserted[x] ?? 0) / row.capacity]))
  const compact = spec.compact === true
  return { animation: false, grid: { left: compact ? 30 : 58, right: compact ? 2 : 6, top: compact ? 20 : 26, bottom: 5 },
    tooltip: { trigger: 'item', confine: true, backgroundColor: theme?.surface, textStyle: { color: theme?.ink },
      formatter: (params: { dataIndex: number }) => {
        const cell = cells[params.dataIndex]
        if (!cell) return ''
        const row = spec.rows[cell[1] ?? 0]
        const x = cell[0] ?? 0
        return `${row?.name ?? ''} · ${spec.weeks[x] ?? ''}<br/>在手占用 ${((cell[2] ?? 0) * 100).toFixed(0)}%`
          + `<br/>本单插入 ${((cell[3] ?? 0) * 100).toFixed(0)}%`
          + `<br/>本单 ${(row?.inserted[x] ?? 0).toFixed(1)} 标准当量件`
      } },
    xAxis: { type: 'category', data: spec.weeks, position: 'top', axisLabel: { interval: 0, fontSize: compact ? 9 : 10, color: theme?.muted },
      axisLine: { show: false }, axisTick: { show: false }, splitLine: { show: false } },
    yAxis: { type: 'category', inverse: true, data: spec.rows.map(row => row.name),
      axisLabel: { fontSize: compact ? 9 : 11, color: theme?.ink }, axisLine: { show: false }, axisTick: { show: false } },
    series: [{ type: 'custom', data: cells,
      renderItem: (params: { dataIndex: number }, api: {
        coord: (point: number[]) => number[]
        size: (point: number[]) => number[]
      }) => {
        const cell = cells[params.dataIndex]
        if (!cell) return { type: 'group', children: [] }
        const point = api.coord([cell[0] ?? 0, cell[1] ?? 0]), size = api.size([1, 1])
        const width = Math.max(4, (size[0] ?? 0) - (compact ? 4 : 8))
        const height = Math.max(8, Math.min(compact ? 18 : 36, (size[1] ?? 0) - (compact ? 4 : 10)))
        const x = (point[0] ?? 0) - width / 2, y = (point[1] ?? 0) - height / 2
        const base = Math.min(1, cell[2] ?? 0), inserted = Math.min(1 - base, cell[3] ?? 0)
        const fill = base >= 0.92 ? palette[3] : base >= 0.7 ? palette[2] : palette[1]
        return { type: 'group', children: [
          { type: 'rect', shape: { x, y, width, height, r: 4 }, style: { fill: theme?.surface, stroke: theme?.border } },
          { type: 'rect', shape: { x, y, width: width * base, height, r: 3 }, style: { fill, opacity: 0.65 } },
          { type: 'rect', shape: { x: x + width * base, y, width: width * inserted, height, r: 1 },
            style: { fill: palette[0] } },
          { type: 'text', style: { x: x + width / 2, y: y + height / 2,
            text: `${Math.round(((cell[2] ?? 0) + (cell[3] ?? 0)) * 100)}%`,
            align: 'center', verticalAlign: 'middle', fontSize: compact ? 9 : 10, fill: theme?.ink } },
        ] }
      } }],
  }
}
