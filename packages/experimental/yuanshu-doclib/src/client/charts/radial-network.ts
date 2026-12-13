/** 紧凑协作关系图选项：适配原生右侧栏，复用主题配色，不添加装饰节点或读取业务数据。 */
import type { EChartsCoreOption } from 'echarts/core'
import type { ChartSpec } from './model.ts'

/** 把受控智能体节点渲染为可缩放关系图，标签与状态均来自实际节点。 */
export function radialNetworkOptions(spec: Extract<ChartSpec, { kind: 'agent-network' }>, palette: readonly string[],
  theme?: { readonly ink?: string; readonly muted?: string; readonly border?: string }): EChartsCoreOption {
  return {
    tooltip: { trigger: 'item', confine: true },
    series: [{
      type: 'graph', layout: 'circular', symbol: 'circle', nodeScaleRatio: 0,
      left: '18%', right: '18%', top: '18%', bottom: '28%', roam: true,
      label: { show: true, position: 'bottom', color: theme?.ink, fontSize: 11, width: 90, overflow: 'truncate', distance: 8 },
      emphasis: { focus: 'adjacency' },
      data: spec.nodes.map((node, index) => ({
        id: node.key, name: node.label,
        symbolSize: index === 0 ? 28 : 16, value: node.caption,
        itemStyle: { color: node.active ? palette[0] : palette[1], borderColor: theme?.border, borderWidth: 1 },
      })),
      links: spec.edges.map(edge => ({ source: edge.source, target: edge.target, value: edge.label,
        lineStyle: { color: edge.active ? palette[0] : theme?.muted, opacity: 0.6, width: 1 } })),
      edgeSymbol: ['none', 'arrow'], edgeSymbolSize: 5,
    }],
  }
}
