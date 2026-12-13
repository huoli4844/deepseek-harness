/** ECharts 引擎按需载入，避免工作台启动时加载全部图表实现。 */
import * as echarts from 'echarts/core'
import { BarChart, CustomChart, EffectScatterChart, FunnelChart, GraphChart, HeatmapChart, LineChart, LinesChart,
  PieChart, SankeyChart, ScatterChart, TreemapChart } from 'echarts/charts'
import { GraphicComponent, GridComponent, LegendComponent, TitleComponent, ToolboxComponent, TooltipComponent,
  VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { parseChartSpec, type ChartSpec } from './model.ts'
import { chartOptions } from './viewmodel.ts'
import { chartPalette } from './palette.ts'
import { alignFlowEdges } from './flow-edges.ts'
import { withChartColors } from './theme-colors.ts'
import { observeChartTheme } from './theme-observer.ts'
import { findFlowCard } from './flow-hit.ts'
import { mountAgentSphere } from './agent-sphere.ts'
import { mountAgentPackets } from './agent-packets.ts'
import { mountNeuralNetwork } from './neural-network.ts'

echarts.use([BarChart, CustomChart, EffectScatterChart, FunnelChart, GraphChart, HeatmapChart, LineChart, LinesChart, PieChart, SankeyChart,
  ScatterChart, TreemapChart, GraphicComponent, GridComponent, LegendComponent, TitleComponent, ToolboxComponent,
  TooltipComponent, VisualMapComponent, CanvasRenderer])

function isBackground(value: unknown): boolean { return value === undefined || value === null }

/** 图表实例的清理与图片导出句柄。 */
export interface MountedChart {
  readonly dispose: () => void
  readonly exportImage: () => void
}

/** 初始化图表并返回清理和图片导出句柄。 */
export function mountChart(element: HTMLDivElement, spec: ChartSpec, onDataClick?: (index: number) => void,
  onZoomStep?: (direction: -1 | 1) => void): MountedChart {
  const instance = echarts.init(element, undefined, { renderer: 'canvas' })
  let currentSpec = spec
  let canvas = '', themeSignature = '', networkColor = ''
  const applyTheme = () => {
    withChartColors(element, (read) => {
      const baseColors = chartPalette(name => read(name))
      const colors = currentSpec.kind === 'cost-strip'
        ? currentSpec.items.map((_, index) => read(`--dsw-chart-series-${index}`, baseColors[index % baseColors.length]))
        : baseColors.map((fallback, index) => read(`--dsw-chart-series-${index}`, fallback))
      networkColor = colors[0] ?? '#58c9cf'
      const surface = read('--dsw-alias-bg-primary', '#ffffff')
      canvas = read('--dsw-alias-bg-secondary', '#f8faff')
      const signature = JSON.stringify([colors, surface, canvas,
        ...['--dsw-alias-label-primary', '--dsw-alias-label-secondary', '--dsw-alias-border-l4',
          '--dsw-alias-label-tertiary', '--dsw-alias-fill-selected'].map(name => read(name))])
      if (signature === themeSignature) return
      themeSignature = signature
      instance.setOption({ color: colors, ...chartOptions(currentSpec, colors, {
        surface,
        ink: read('--dsw-alias-label-primary', '#1e2c43'),
        muted: read('--dsw-alias-label-secondary', '#64758d'),
        border: read('--dsw-alias-border-l4', '#d9e0e9'),
        line: read('--dsw-alias-label-secondary', '#64758d'),
        iconFill: read('--dsw-alias-fill-selected', '#edf3ff'),
      }) }, { replaceMerge: ['series'] })
    })
  }
  applyTheme()
  const neural = spec.kind === 'agent-network' && spec.layout === 'neural' ? mountNeuralNetwork(instance, element, spec, onDataClick) : undefined
  const sphere = spec.kind === 'agent-network' && !neural && spec.layout !== 'radial' ? mountAgentSphere(instance, element, spec.motion, () => networkColor) : undefined
  const packets = spec.kind === 'agent-network' && !neural && spec.layout !== 'radial' ? mountAgentPackets(instance, element, spec, () => networkColor) : undefined
  const flowEdges = spec.kind === 'business-flow' ? alignFlowEdges(instance) : undefined
  const releaseTheme = observeChartTheme(element, () => { applyTheme(); flowEdges?.refresh(); sphere?.refresh(); neural?.refresh() })
  const updateNetwork = (event: Event): void => {
    if (spec.kind !== 'agent-network' || !(event instanceof CustomEvent)) return
    try {
      const next = parseChartSpec(event.detail)
      if (next.kind !== 'agent-network' || currentSpec.kind !== 'agent-network' || next.motion !== spec.motion) return
      const geometryChanged = JSON.stringify([currentSpec.nodes, currentSpec.edges]) !== JSON.stringify([next.nodes, next.edges])
      currentSpec = next
      packets?.update(next)
      neural?.update(next)
      if (geometryChanged && !neural) { themeSignature = ''; applyTheme() }
    } catch { /* 非法图谱更新不影响已显示的信息流。 */ }
  }
  if (spec.kind === 'agent-network') element.addEventListener('chart-network-update', updateNetwork)
  const updateWaveform = (event: Event): void => {
    if (spec.kind !== 'waveform' || !(event instanceof CustomEvent)) return
    try {
      const next = parseChartSpec(event.detail)
      if (next.kind !== 'waveform' || next.motion !== spec.motion) return
      currentSpec = next
      themeSignature = ''
      applyTheme()
    } catch { /* 丢弃无效采样，保留最后一次有效波形。 */ }
  }
  if (spec.kind === 'waveform') element.addEventListener('chart-waveform-update', updateWaveform)
  const updateData = (event: Event): void => {
    if (!(event instanceof CustomEvent)) return
    try {
      const next = parseChartSpec(event.detail)
      if (next.kind !== spec.kind || next.kind !== 'combo') return
      currentSpec = next; themeSignature = ''; applyTheme()
    } catch { /* 无效采样保留最后一帧有效曲线。 */ }
  }
  if (spec.kind === 'combo') element.addEventListener('chart-data-update', updateData)
  if (onDataClick && spec.kind !== 'business-flow' && !neural) instance.on('click', (event) => {
    if (event.dataType !== 'edge' && typeof event.dataIndex === 'number') {
      onDataClick(event.dataIndex)
    }
  })
  const graphLayer = spec.kind === 'business-flow' ? element.parentElement : null
  let endPan: (() => void) | undefined
  let releaseSelection: (() => void) | undefined
  let panX = Number(graphLayer?.dataset.panX ?? 0), panY = Number(graphLayer?.dataset.panY ?? 0)
  if (graphLayer) {
    const zr = instance.getZr()
    const selectCard = (event: { offsetX: number; offsetY: number }): void => {
      const index = findFlowCard(instance, event.offsetX, event.offsetY)
      if (index === undefined) return
      instance.dispatchAction({ type: 'downplay', seriesIndex: 0 })
      instance.dispatchAction({ type: 'highlight', seriesIndex: 0, dataIndex: index })
      onDataClick?.(index)
    }
    zr.on('click', selectCard)
    releaseSelection = () => { zr.off('click', selectCard) }
    zr.on('mousedown', (event) => {
      if (!isBackground(event.target)) return
      const pointer = event.event
      if (!('clientX' in pointer) || !('clientY' in pointer)) return
      endPan?.()
      const startX = pointer.clientX, startY = pointer.clientY
      const originX = panX, originY = panY
      const move = (next: PointerEvent): void => {
        panX = originX + next.clientX - startX
        panY = originY + next.clientY - startY
        graphLayer.dataset.panX = String(panX)
        graphLayer.dataset.panY = String(panY)
        graphLayer.style.transform = `translate3d(${panX}px, ${panY}px, 0)`
      }
      const stop = (): void => {
        window.removeEventListener('pointermove', move)
        window.removeEventListener('pointerup', stop)
        window.removeEventListener('pointercancel', stop)
        endPan = undefined
      }
      endPan = stop
      window.addEventListener('pointermove', move)
      window.addEventListener('pointerup', stop, { once: true })
      window.addEventListener('pointercancel', stop, { once: true })
    })
  }
  let lastWheel = 0
  const handleWheel = (event: WheelEvent): void => {
    if (spec.kind !== 'business-flow' || !onZoomStep) return
    event.preventDefault()
    if (Math.abs(event.deltaY) < 1 || Date.now() - lastWheel < 120) return
    lastWheel = Date.now()
    onZoomStep(event.deltaY < 0 ? 1 : -1)
  }
  if (spec.kind === 'business-flow') element.addEventListener('wheel', handleWheel, { passive: false })
  const observer = new ResizeObserver(() => { instance.resize(); flowEdges?.refresh(); sphere?.refresh(); neural?.refresh() })
  observer.observe(element)
  return {
    dispose: () => { releaseTheme(); endPan?.(); releaseSelection?.(); flowEdges?.dispose(); element.removeEventListener('wheel', handleWheel)
      element.removeEventListener('chart-network-update', updateNetwork)
      element.removeEventListener('chart-waveform-update', updateWaveform)
      element.removeEventListener('chart-data-update', updateData)
      packets?.dispose(); sphere?.dispose(); neural?.dispose(); observer.disconnect(); instance.dispose() },
    exportImage: () => {
      const link = document.createElement('a')
      link.download = `${spec.title.replaceAll(/[\\/:*?"<>|]/gu, '_')}.png`
      link.href = instance.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: canvas })
      link.click()
    },
  }
}
