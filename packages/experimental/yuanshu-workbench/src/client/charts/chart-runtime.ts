/** ECharts 引擎按需载入，避免工作台启动时加载全部图表实现。 */
import * as echarts from 'echarts/core'
import { BarChart, CustomChart, FunnelChart, HeatmapChart, LineChart, PieChart, SankeyChart, ScatterChart, TreemapChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import type { ChartSpec } from './model.ts'
import { chartOptions } from './viewmodel.ts'

echarts.use([BarChart, CustomChart, FunnelChart, HeatmapChart, LineChart, PieChart, SankeyChart,
  ScatterChart, TreemapChart, GridComponent, LegendComponent, TooltipComponent, VisualMapComponent, CanvasRenderer])

/** 初始化图表并返回清理函数。 */
export function mountChart(element: HTMLDivElement, spec: ChartSpec): () => void {
  const instance = echarts.init(element, undefined, { renderer: 'canvas' })
  const styles = getComputedStyle(element)
  const tokens = ['brand-primary', 'state-success-primary', 'state-warn-primary', 'state-error-primary', 'label-secondary']
  const colors = tokens.map(token => styles.getPropertyValue(`--dsw-alias-${token}`).trim())
  instance.setOption({ color: colors, ...chartOptions(spec, colors) })
  const observer = new ResizeObserver(() => { instance.resize() })
  observer.observe(element)
  return () => { observer.disconnect(); instance.dispose() }
}
