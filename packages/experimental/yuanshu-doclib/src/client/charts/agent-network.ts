/** 智能体协同图共享渲染：受控节点与定向信息流；不持有业务状态、不请求数据或执行任务。 */
import type { EChartsCoreOption } from 'echarts/core'
import type { ChartSpec } from './model.ts'
import { radialNetworkOptions } from './radial-network.ts'

/** 把固定坐标节点投影为脉冲节点和持续移动的信息流，支持关闭动态效果。 */
export function agentNetworkOptions(spec: Extract<ChartSpec, { kind: 'agent-network' }>, palette: readonly string[],
  theme?: { readonly ink?: string; readonly muted?: string; readonly border?: string }): EChartsCoreOption {
  if (spec.layout === 'radial') return radialNetworkOptions(spec, palette, theme)
  if (spec.layout === 'neural') return { animation: false, tooltip: { show: false }, series: [] }
  const paths = spec.edges.map((edge) => {
    const from = spec.nodes.find(node => node.key === edge.source)
    const to = spec.nodes.find(node => node.key === edge.target)
    if (!from || !to) throw new Error('智能体信息流引用的节点不存在')
    const task = edge.source.startsWith('task-'), review = edge.target.startsWith('review-')
    return { coords: [[from.x, from.y], [to.x, to.y]], name: edge.label,
      lineStyle: { color: review ? palette[2] : task ? palette[1] : palette[0], width: edge.active ? 1.2 : 0.65,
        opacity: 0.4, curveness: 0 } }
  })
  return {
    animation: false,
    grid: { left: 22, right: 22, top: 30, bottom: 42 },
    xAxis: { type: 'value', min: 0, max: 100, show: false },
    yAxis: { type: 'value', min: 0, max: 100, show: false },
    tooltip: { show: false },
    series: [
      { type: 'lines', coordinateSystem: 'cartesian2d', silent: true, z: 1, data: paths,
        lineStyle: { curveness: 0 } },
      { type: 'lines', coordinateSystem: 'cartesian2d', silent: true, z: 2,
        data: [],
        effect: { show: false }, lineStyle: { curveness: 0 } },
      { type: 'effectScatter', coordinateSystem: 'cartesian2d', z: 3, showEffectOn: 'render',
        rippleEffect: { scale: 1, number: 0 },
        label: { show: false, position: 'bottom', distance: 13, color: theme?.ink, fontSize: 12,
          formatter: (params: { dataIndex: number }) => {
            const node = spec.nodes[params.dataIndex]
            return node ? `{title|${node.label}}\n{caption|${node.caption}}` : ''
          },
          rich: { title: { color: theme?.ink, fontSize: 12, lineHeight: 20, fontWeight: 'bold' },
            caption: { color: theme?.muted, fontSize: 10, lineHeight: 16 } } },
        data: spec.nodes.map(node => ({ name: node.key, value: [node.x, node.y],
          symbol: 'circle', symbolSize: node.key === 'brain' ? 2 : node.key.startsWith('port-') ? 5 : 4,
          itemStyle: { color: node.waiting ? palette[2] : node.active ? palette[0] : palette[1],
            opacity: node.key === 'brain' ? 0 : node.active ? 1 : 0.4,
            borderColor: node.selected ? theme?.ink : palette[0], borderWidth: node.selected ? 3 : 1,
            shadowBlur: node.active ? 22 : 5, shadowColor: palette[0] } })) },
    ],
  }
}
