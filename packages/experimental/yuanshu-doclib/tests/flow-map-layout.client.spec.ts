/** 业务流程图谱 SVG 布局验证：画布尺寸、直线、绕行干线与曲线标签避让。 */
import { expect, it } from 'vitest'
import { parseChartSpec } from '../src/client/charts/model.ts'
import {
  FLOW_CARD_HALF_HEIGHT, FLOW_CARD_HALF_WIDTH, FLOW_CARD_WIDTH, FLOW_MAP_PADDING, layoutFlowMap,
} from '../src/client/charts/flow-map-layout.ts'

function flowSpec(edges: readonly { source: string; target: string; label?: string; highlight?: boolean }[]) {
  return parseChartSpec({
    kind: 'business-flow', title: '测试流程', zoom: 1, render: 'svg',
    nodes: [
      { key: 'a', label: '请购管理', caption: '共 3 条', x: 300, y: 150, selected: true },
      { key: 'b', label: '采购订单', caption: '共 4 条', x: 760, y: 150, selected: false },
      { key: 'c', label: '到货登记', caption: '共 2 条', x: 760, y: 420, selected: false },
    ],
    edges: edges.map((edge, index) => ({ key: `e${index}`, showLabel: true, ...edge })),
  }) as Extract<ReturnType<typeof parseChartSpec>, { kind: 'business-flow' }>
}

it('按节点范围计算画布并保留画布留白', () => {
  const layout = layoutFlowMap(flowSpec([]))
  expect(layout.width).toBe(760 + FLOW_CARD_HALF_WIDTH + FLOW_MAP_PADDING)
  expect(layout.height).toBe(420 + FLOW_CARD_HALF_HEIGHT + FLOW_MAP_PADDING)
})

it('同行关系绘制水平直线并把标签放在连线中点', () => {
  const layout = layoutFlowMap(flowSpec([{ source: 'a', target: 'b', label: '下达订单', highlight: true }]))
  const route = layout.routes[0]!
  expect(route.highlight).toBe(true)
  expect(route.d).toMatch(/^M422 150 L638 150$/u)
  expect(route.label).toMatchObject({ x: 530, y: 150, highlight: true, lines: ['下达订单'] })
})

it('同列跨越卡片的关系走左侧干线并自动避让卡片标签', () => {
  const spec = flowSpec([
    { source: 'a', target: 'b', label: '下达订单' },
    { source: 'b', target: 'c', label: '归集并审核到货' },
  ])
  const extended = parseChartSpec({
    ...spec,
    nodes: [...spec.nodes, { key: 'd', label: '末节点', caption: '共 1 条', x: 760, y: 690, selected: false }],
    edges: [...spec.edges, { key: 'e2', source: 'b', target: 'd', label: '正式入库后申请结算款', showLabel: true }],
  }) as ReturnType<typeof flowSpec>
  const layout = layoutFlowMap(extended)
  const crossing = layout.routes[2]!
  expect(crossing.d).toContain(' Q')
  expect(Math.abs((crossing.label?.x ?? 0) - 760)).toBeGreaterThan(FLOW_CARD_HALF_WIDTH)
})

it('斜向关系使用平滑曲线并裁到卡片边界', () => {
  const layout = layoutFlowMap(flowSpec([{ source: 'a', target: 'c', label: '按实付及逐笔分配核对付款' }]))
  const route = layout.routes[0]!
  expect(route.d).toMatch(/^M[\d.]+ [\d.]+ C/u)
  const start = /^M([\d.]+) ([\d.]+)/u.exec(route.d)
  expect(Number(start?.[1])).toBeGreaterThanOrEqual(300 - FLOW_CARD_WIDTH)
  expect(Number(start?.[2])).toBeLessThanOrEqual(420)
  expect(route.label?.lines).toHaveLength(2)
})
