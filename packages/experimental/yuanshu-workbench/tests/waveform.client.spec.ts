/** 受控波形的通道稳定性与动效契约；不采集真实设备或启动浏览器。 */
import { expect, it } from 'vitest'
import { parseChartSpec } from '../../yuanshu-doclib/src/client/charts/model.ts'
import { chartOptions } from '../../yuanshu-doclib/src/client/charts/viewmodel.ts'

const channel = { key: 'brain', label: '元枢智慧脑', load: 64, values: Array.from({ length: 56 }, (_, index) => Math.sin(index)) }

it('波形通道使用稳定标识和平滑更新，关闭动效时只保留静态采样', () => {
  const spec = parseChartSpec({ kind: 'waveform', title: '实时波形', motion: true, channels: [channel] })
  expect(chartOptions(spec, ['#39c9d6'])).toMatchObject({ animation: true, animationDurationUpdate: 500,
    series: [{ id: 'brain-baseline', type: 'line' }, { id: 'brain', type: 'line', showSymbol: false }] })
  expect(chartOptions(parseChartSpec({ ...spec, motion: false }), ['#39c9d6'])).toMatchObject({ animation: false, animationDurationUpdate: 0 })
})

it('波形拒绝不合法的负载比例或过短采样，避免无约束图表配置进入运行时', () => {
  expect(() => parseChartSpec({ kind: 'waveform', title: '实时波形', motion: true, channels: [{ ...channel, load: 101 }] })).toThrow()
  expect(() => parseChartSpec({ kind: 'waveform', title: '实时波形', motion: true, channels: [{ ...channel, values: [1] }] })).toThrow()
})
