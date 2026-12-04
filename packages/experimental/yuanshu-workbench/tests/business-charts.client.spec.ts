/** 验证固定图表目录覆盖全部类型并拒绝无效业务数据。 */
import { describe, expect, it } from 'vitest'
import { parseChartSpec } from '../src/client/charts/model.ts'
import { chartOptions } from '../src/client/charts/viewmodel.ts'
import { chartPalette } from '../src/client/charts/palette.ts'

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
