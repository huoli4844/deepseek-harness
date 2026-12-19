/** 验证大图谱与回环关系的自动排布；不依赖网络或界面。 */
import { describe, expect, it } from 'vitest'
import type { FlowCatalog } from '../../yuanshu-doclib/src/client/business-flow/model.ts'
import type { ChartSpec } from '../../yuanshu-doclib/src/client/charts/model.ts'
import { chartOptions } from '../../yuanshu-doclib/src/client/charts/viewmodel.ts'
import { layoutFlow, selectFlowGroup, showAdjacentEdgeLabel } from '../../yuanshu-doclib/src/client/business-flow/viewmodel.ts'

describe('业务流程图谱自动排布', () => {
  it('保留回环图的全部节点关系，主链不再按固定列数折返', () => {
    const keys = Array.from({ length: 54 }, (_, index) => `node-${index}`)
    const catalog: FlowCatalog = {
      key: 'delivery', title: '交付流程',
      nodes: keys.map(key => ({ key, label: key })),
      groups: [{ key: 'main', nodes: keys, edges: [
        ...keys.slice(1).map((key, index) => ({ key: `edge-${index}`, source: keys[index] ?? '', target: key })),
        { key: 'cycle', source: keys.at(-1) ?? '', target: keys[0] ?? '' },
      ] }],
    }
    const result = layoutFlow(catalog)
    expect(result.nodes).toHaveLength(keys.length)
    expect(result.edges).toHaveLength(keys.length)
    expect(new Set(result.nodes.map(node => `${node.x},${node.y}`)).size).toBe(keys.length)
    expect(new Set(result.nodes.map(node => node.x)).size).toBe(keys.length)
    const first = result.edges[0], last = result.edges.at(-1)
    if (!first || !last) throw new Error('测试图谱关系缺失')
    expect(showAdjacentEdgeLabel(first, result.nodes)).toBe(true)
    expect(showAdjacentEdgeLabel(last, result.nodes)).toBe(false)
  })
  it('分支在同层展开，汇合位于下游，反馈边不推动布局', () => {
    const nodes = ['a', 'b', 'c', 'd'].map(key => ({ key, label: key }))
    const edges = [
      { key: 'ab', source: 'a', target: 'b' }, { key: 'ac', source: 'a', target: 'c' },
      { key: 'bd', source: 'b', target: 'd' }, { key: 'cd', source: 'c', target: 'd' },
      { key: 'back', source: 'd', target: 'a', affectsLayout: false },
    ]
    const catalog: FlowCatalog = { key: 'test', title: '测试', nodes, groups: [
      { key: 'main', nodes: ['a'], edges: edges.slice(0, 2) },
      { key: 'branch', nodes: ['d'], edges: edges.slice(2) },
    ] }
    const result = layoutFlow(catalog)
    const a = result.nodes.find(node => node.key === 'a'), b = result.nodes.find(node => node.key === 'b')
    const c = result.nodes.find(node => node.key === 'c'), d = result.nodes.find(node => node.key === 'd')
    expect(b?.x).toBe(c?.x)
    expect(b?.y).not.toBe(c?.y)
    expect(a?.x).toBeLessThan(b?.x ?? 0)
    expect(d?.x).toBeGreaterThan(c?.x ?? 0)
    const main = selectFlowGroup(catalog, 'main')
    expect(main.nodes.map(node => node.key)).toEqual(['a', 'b', 'c'])
    expect(layoutFlow(main).edges).toHaveLength(2)
    expect(selectFlowGroup(catalog, '')).toBe(catalog)
  })
  it('业务图谱按布局像素坐标直接映射画布，不做默认缩放居中', () => {
    const spec: ChartSpec = {
      kind: 'business-flow', title: '测试', zoom: 1,
      nodes: [
        { key: 'a', label: 'a', x: 160, y: 100, selected: false },
        { key: 'b', label: 'b', x: 510, y: 238, selected: false },
      ],
      edges: [{ key: 'ab', source: 'a', target: 'b' }],
    }
    expect(chartOptions(spec, ['#000000']).series).toEqual([
      expect.objectContaining({ left: 160, top: 100, width: 350, height: 138, preserveAspect: false }),
    ])
  })
})
