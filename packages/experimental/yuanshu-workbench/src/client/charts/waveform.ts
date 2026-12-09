/** 共享多通道实时波形选项；只绘制受控采样窗口，不采集设备、不生成或调度业务消息。 */
import type { EChartsCoreOption } from 'echarts/core'
import type { ChartSpec } from './model.ts'

/** 固定各通道的位置，更新仅平滑移动采样折线，适合紧凑监控窗口。 */
export function waveformOptions(spec: Extract<ChartSpec, { kind: 'waveform' }>, palette: readonly string[],
  theme?: { readonly ink?: string; readonly muted?: string; readonly border?: string }): EChartsCoreOption {
  const count = spec.channels.length, row = 96 / count
  return {
    animation: spec.motion, animationDuration: 0, animationDurationUpdate: spec.motion ? 500 : 0,
    animationEasingUpdate: 'linear', tooltip: { show: false },
    title: spec.channels.flatMap((channel, index) => [
      { text: channel.label, left: 0, top: `${2 + index * row}%`, padding: 0,
        textStyle: { color: theme?.ink, fontSize: 9, fontWeight: 'normal', lineHeight: 16 } },
      { text: `${channel.load}%`, right: 0, top: `${2 + index * row}%`, padding: 0,
        textStyle: { color: palette[index % palette.length], fontSize: 9, fontWeight: 'normal', lineHeight: 16 } },
    ]),
    grid: spec.channels.map((_, index) => ({ left: 100, right: 34, top: `${2 + index * row}%`, height: `${row - 3}%` })),
    xAxis: spec.channels.map((channel, index) => ({ gridIndex: index, type: 'category', show: false,
      boundaryGap: false, data: channel.values.map((_, sample) => sample) })),
    yAxis: spec.channels.map((_, index) => ({ gridIndex: index, type: 'value', show: false, min: -1.1, max: 1.1 })),
    series: spec.channels.flatMap((channel, index) => [
      { id: `${channel.key}-baseline`, type: 'line', xAxisIndex: index, yAxisIndex: index,
        data: channel.values.map(() => 0), showSymbol: false, silent: true,
        lineStyle: { color: theme?.border, width: 0.6, opacity: 0.65 } },
      { id: channel.key, name: channel.label, type: 'line', xAxisIndex: index, yAxisIndex: index,
        data: channel.values, showSymbol: false, silent: true, smooth: false,
        lineStyle: { color: palette[index % palette.length], width: 1.2, shadowBlur: 5, shadowColor: palette[index % palette.length] } },
    ]),
  }
}
