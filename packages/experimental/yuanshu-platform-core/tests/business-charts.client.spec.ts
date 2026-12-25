/** 验证固定图表目录覆盖全部类型并拒绝无效业务数据。 */
import { describe, expect, it } from 'vitest'
import { parseChartSpec } from '../../yuanshu-doclib/src/client/charts/model.ts'
import { chartOptions } from '../../yuanshu-doclib/src/client/charts/viewmodel.ts'
import { chartPalette } from '../../yuanshu-doclib/src/client/charts/palette.ts'
import { layoutOntologyGraph3D, projectOntologyPoint } from '../../yuanshu-doclib/src/client/charts/ontology-graph-3d.ts'

const axis = { labels: ['一月', '二月'], series: [{ name: '收入', values: [10, 20] }] }
const items = [{ name: '项目', value: 10 }]
const colors = ['red', 'green', 'blue']

const samples = [
  { kind: 'line', title: '折线', data: axis },
  { kind: 'bar', title: '分组柱状', stacked: false, data: axis },
  { kind: 'bar', title: '堆叠柱状', stacked: true, data: axis },
  { kind: 'area', title: '堆叠面积', data: axis },
  { kind: 'combo', title: '组合', data: axis, lineSeries: ['收入'] },
  { kind: 'donut', title: '环形', items },
  { kind: 'heatmap', title: '热力', xLabels: ['一月'], yLabels: ['项目'], cells: [{ x: 0, y: 0, value: 1 }] },
  { kind: 'scatter', title: '散点', bubble: false, points: [{ name: '项目', x: 1, y: 2 }] },
  { kind: 'scatter', title: '气泡', bubble: true, points: [{ name: '项目', x: 1, y: 2, size: 8 }] },
  { kind: 'waterfall', title: '瀑布', labels: ['收入'], values: [10] },
  { kind: 'funnel', title: '漏斗', items },
  { kind: 'treemap', title: '树图', items },
  { kind: 'gantt', title: '甘特', tasks: [{ name: '立项', start: '2026-01-01', end: '2026-01-02' }] },
  { kind: 'sankey', title: '桑基', nodes: [{ name: '收入' }, { name: '成本' }],
    links: [{ source: '收入', target: '成本', value: 10 }] },
] as const

describe('工作台固定图表目录', () => {
  it('智能体连线保持静止并关闭节点脉冲，拦截无效节点和缺失分发端口', () => {
    const input = { kind: 'agent-network', title: '协同', motion: true, nodes: [
      { key: 'brain', label: '智慧脑', caption: '协同', x: 50, y: 50, selected: false, active: true, waiting: false },
      { key: 'equipment', label: '设备保障', caption: '核验', x: 50, y: 10, selected: true, active: true, waiting: true },
    ], edges: [{ source: 'brain', target: 'equipment', label: '设备信息', active: true }] }
    expect(chartOptions(parseChartSpec(input), colors)).toMatchObject({ series: [
      { type: 'lines' }, { type: 'lines', effect: { show: false } }, { type: 'effectScatter', rippleEffect: { number: 0 } },
    ] })
    expect(chartOptions(parseChartSpec({ ...input, motion: false }), colors)).toMatchObject({ series: [
      { type: 'lines' }, { effect: { show: false } }, { rippleEffect: { number: 0 } },
    ] })
    expect(() => parseChartSpec({ ...input, edges: [{ source: 'brain', target: 'missing', label: '无效', active: true }] })).toThrow()
    expect(() => parseChartSpec({ ...input, routes: [{ key: '消息', source: 'equipment', target: 'equipment' }] })).toThrow('缺少端口')
  })
  it('设备泳道支持同设备多个时段与精确小时，时区按时间戳解析', () => {
    const spec = parseChartSpec({ kind: 'gantt', title: '设备排期', tasks: [
      { name: '生产', lane: 'MC-017', start: '2026-12-07T08:00:00+08:00', end: '2026-12-07T12:00:00+08:00' },
      { name: '检修', lane: 'MC-017', start: '2026-12-07T12:00:00+08:00', end: '2026-12-07T13:00:00+08:00' },
    ] })
    const option = chartOptions(spec, colors)
    expect(option).toMatchObject({ yAxis: { data: ['MC-017'] },
      xAxis: { minInterval: 3_600_000, max: Date.parse('2026-12-07T13:00:00+08:00') },
      series: [{ data: [[0, Date.parse('2026-12-07T08:00:00+08:00'), Date.parse('2026-12-07T12:00:00+08:00')],
        [0, Date.parse('2026-12-07T12:00:00+08:00'), Date.parse('2026-12-07T13:00:00+08:00')]] }],
    })
    expect(() => parseChartSpec({ kind: 'gantt', title: '错误时段', tasks: [
      { name: '检修', start: '2026-12-07T12:00:00+08:00', end: '2026-12-07T10:00:00+08:00' },
    ] })).toThrow()
  })
  it('排程按北京业务日覆盖全天并保留状态语义与主题', () => {
    const spec = parseChartSpec({ kind: 'gantt', title: '生产排程', tasks: [
      { name: '待验收', start: '2026-12-07', end: '2026-12-07', tone: 'warning' },
    ] })
    expect(spec).toMatchObject({ tasks: [{ tone: 'warning' }] })
    const option = chartOptions(spec, colors, { ink: '#d6e9ee', muted: '#8eabb8', border: '#244453' })
    expect(option).toMatchObject({
      xAxis: { min: Date.parse('2026-12-07T00:00:00+08:00'), max: Date.parse('2026-12-08T00:00:00+08:00'),
        axisLabel: { color: '#8eabb8' }, splitLine: { lineStyle: { color: '#244453' } } },
      tooltip: { textStyle: { color: '#d6e9ee' } },
    })
    expect(() => parseChartSpec({ kind: 'gantt', title: '无效状态', tasks: [
      { name: '待验收', start: '2026-12-07', end: '2026-12-07', tone: 'invalid' },
    ] })).toThrow()
  })
  it('紧凑经营图保留绘图区并使用主题色显示坐标和图例', () => {
    const option = chartOptions(parseChartSpec({ kind: 'combo', title: '经营收入', compact: true,
      data: axis, lineSeries: ['收入'] }), colors, { ink: '#d6e9ee', muted: '#8eabb8', border: '#244453' })
    expect(option).toMatchObject({ grid: { bottom: 4, left: 5 }, legend: { textStyle: { color: '#8eabb8' } },
      xAxis: { axisLabel: { width: 76, overflow: 'truncate', hideOverlap: true, rotate: 0 } },
      yAxis: { splitNumber: 3, splitLine: { lineStyle: { color: '#244453' } } } })
    expect(chartOptions(parseChartSpec(samples[1]), colors)).toMatchObject({ grid: { bottom: 48, left: 52 } })
  })
  it.each(samples)('$title 可生成图表选项', (sample) => {
    const spec = parseChartSpec(sample)
    const option = chartOptions(spec, colors)
    expect(option.series).toBeTruthy()
    expect(JSON.stringify(option)).not.toContain('undefined')
  })

  it('拦截横轴错位、无效引用及错误任务日期', () => {
    expect(() => parseChartSpec({ kind: 'line', title: '错位', data: { labels: ['一月'],
      series: [{ name: '收入', values: [1, 2] }] } })).toThrow()
    expect(() => parseChartSpec({ kind: 'heatmap', title: '越界', xLabels: ['一月'],
      yLabels: ['项目'], cells: [{ x: 1, y: 0, value: 1 }] })).toThrow()
    expect(() => parseChartSpec({ kind: 'gantt', title: '日期', tasks: [{ name: '立项',
      start: '2026-02-01', end: '2026-01-01' }] })).toThrow()
    expect(() => parseChartSpec({ kind: 'sankey', title: '引用', nodes: [{ name: '收入' }, { name: '成本' }],
      links: [{ source: '收入', target: '利润', value: 1 }] })).toThrow()
  })

  it('本体图谱校验节点引用并生成二维关系图与三维投影', () => {
    const input = { kind: 'ontology-graph', title: '企业本体图谱', zoom: 1, showLabels: false, mode: '3d', autoRotate: true,
      nodes: [{ id: 0, label: '采购管理', category: 'process', x: 0, y: 0, active: true },
        { id: 1, label: '采购订单', category: 'object', x: 10, y: 5, active: false }],
      edges: [{ source: 0, target: 1, label: '', active: true }] }
    const spec = parseChartSpec(input)
    expect(spec).toMatchObject({ kind: 'ontology-graph', mode: '3d' })
    expect(chartOptions(spec, colors)).toMatchObject({ series: [{ type: 'graph', layout: 'none', data: [
      { id: '0', name: '采购管理', x: 0, y: 0 }, { id: '1', name: '采购订单', x: 10, y: 5 }] }] })
    expect(() => parseChartSpec({ ...input, edges: [{ source: 0, target: 9, label: '', active: false }] })).toThrow('本体图谱')
    expect(() => parseChartSpec({ ...input, nodes: [input.nodes[0], input.nodes[0]] })).toThrow('本体图谱')
    if (spec.kind !== 'ontology-graph') throw new Error('本体图谱规格缺失')
    const layout = layoutOntologyGraph3D(spec.nodes)
    expect(layout.size).toBe(2)
    for (const point of layout.values()) expect(Math.hypot(point.x, point.y, point.z)).toBeGreaterThan(0.05)
    const projected = projectOntologyPoint(layout.get(0) ?? { x: 0, y: 0, z: 0 },
      { yaw: 0, pitch: 0, zoom: 1 }, 600, 400)
    expect(Number.isFinite(projected.x) && Number.isFinite(projected.y) && projected.scale > 0).toBe(true)
  })

  it('折线在悬停时保留线条颜色和宽度', () => {
    const option = chartOptions(parseChartSpec(samples[0]), colors)
    expect(option.series).toMatchObject([{ type: 'line', color: 'red', lineStyle: { color: 'red', width: 2 },
      emphasis: { focus: 'none', lineStyle: { color: 'red', width: 2 } } }])
  })

  it('环图只在底部图例显示类别，避免扇区外标签重复和挤压图形', () => {
    const option = chartOptions(parseChartSpec({ kind: 'donut', title: '状态', items: [
      { name: '执行中', value: 1 }, { name: '已完成', value: 2 },
    ] }), colors)
    expect(option).toMatchObject({ legend: { bottom: 0 }, series: [{ type: 'pie',
      label: { show: false }, labelLine: { show: false } }] })
  })

  it('图表用信息色作为首个序列颜色，避免浅色主题品牌文字色呈黑色', () => {
    const names: string[] = []
    chartPalette((name) => { names.push(name); return 'blue' })
    expect(names[0]).toBe('--dsw-alias-state-info-primary')
    expect(names).not.toContain('--dsw-alias-brand-primary')
  })
})
