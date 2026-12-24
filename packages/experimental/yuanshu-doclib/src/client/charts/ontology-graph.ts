/** 将本体领域数据映射为共享图表选项，不读取文件或持有图表实例。 */
import type { EChartsCoreOption } from 'echarts/core'
import type { ChartSpec } from './model.ts'
import type { FlowColors } from './viewmodel.ts'

const colorIndex = { process: 0, object: 1, state: 2 }

/** 保留固定坐标，允许缩放、拖动画布和查看关系名称。 */
export function ontologyGraphOptions(spec: Extract<ChartSpec, { kind: 'ontology-graph' }>,
  palette: readonly string[], theme: FlowColors): EChartsCoreOption {
  const focus = spec.nodes.some(node => node.active)
  const accent = palette[3] ?? theme.ink
  return {
    animation: false,
    tooltip: { trigger: 'item', confine: true, renderMode: 'richText',
      backgroundColor: theme.surface, borderColor: theme.border, textStyle: { color: theme.ink, fontSize: 12 } },
    series: [{
      type: 'graph', layout: 'none', roam: true, zoom: spec.zoom, scaleLimit: { min: 0.5, max: 5 },
      nodeScaleRatio: 0.55, left: '5%', right: '5%', top: '5%', bottom: '5%',
      edgeSymbol: ['none', 'none'],
      label: { position: 'right', color: theme.ink, fontSize: 11 },
      labelLayout: { hideOverlap: true },
      emphasis: { focus: 'adjacency', label: { show: true }, lineStyle: { opacity: 0.9, width: 2 } },
      data: spec.nodes.map(node => ({
        id: String(node.id), name: node.label, x: node.x, y: node.y,
        symbolSize: node.active ? 13 : 7,
        itemStyle: { color: palette[colorIndex[node.category]], opacity: focus && !node.active ? 0.56 : 1,
          borderColor: accent, borderWidth: node.active ? 2 : 0 },
        label: { show: spec.showLabels || node.active },
      })),
      links: spec.edges.map(edge => ({
        source: String(edge.source), target: String(edge.target), value: edge.label,
        lineStyle: { color: edge.active ? accent : theme.line, width: edge.active ? 2 : 0.7,
          opacity: edge.active ? 0.92 : 0.19 },
      })),
    }],
  }
}
