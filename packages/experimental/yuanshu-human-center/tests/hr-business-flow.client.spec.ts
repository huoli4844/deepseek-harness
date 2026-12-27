/** 人力业务图谱投影测试：验证节点数量、分组选择与连线标签生成。 */
import { expect, it } from 'vitest'
import type { FlowCatalog } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import { hrFlowGraph, hrFlowGroupKey } from '../src/client/modules/human-center/hr-business-flow-viewmodel.ts'

const catalog: FlowCatalog = {
  key: 'hr', title: '员工全生命周期',
  nodes: [
    { key: 'hr/candidates', label: '候选人', caption: '登记招聘对象', icon: 'user-search' },
    { key: 'hr/interviews', label: '面试安排', caption: '面试与反馈', icon: 'calendar' },
  ],
  groups: [{ key: 'main', label: '主流程', nodes: ['hr/candidates', 'hr/interviews'],
    edges: [{ key: 'e1', source: 'hr/candidates', target: 'hr/interviews', label: '安排面试' }] }],
}

it('优先展示主流程分组并回退到可用分组', () => {
  expect(hrFlowGroupKey(catalog, '')).toBe('main')
  expect(hrFlowGroupKey(catalog, 'unknown')).toBe('main')
})

it('节点数量替换为共 N 条并保留连线业务说明', () => {
  const graph = hrFlowGraph(catalog, { 'hr/candidates': 8, 'hr/interviews': 5 }, 'main', '', 1, '')
  expect(graph.nodes.map(node => node.caption)).toEqual(['• 共 8 条', '• 共 5 条'])
  expect(graph.spec?.title).toBe('员工全生命周期')
  expect(graph.spec?.render).toBe('svg')
  expect(graph.spec?.edges[0]?.label).toBe('安排面试')
  expect(graph.spec?.edges[0]?.showLabel).toBe(true)
  expect(graph.spec?.edges[0]?.highlight).toBe(false)
  expect(graph.edges).toHaveLength(1)
})

it('选中节点时高亮相邻关系并保持 SVG 渲染', () => {
  const graph = hrFlowGraph(catalog, {}, 'main', '', 1, 'hr/candidates')
  expect(graph.spec?.nodes[0]?.selected).toBe(true)
  expect(graph.spec?.edges[0]?.highlight).toBe(true)
})

it('按关键字过滤节点并同步裁剪关系', () => {
  const graph = hrFlowGraph(catalog, {}, 'main', '面试', 1, 'hr/interviews')
  expect(graph.nodes.map(node => node.key)).toEqual(['hr/interviews'])
  expect(graph.edges).toEqual([])
  expect(graph.spec?.nodes[0]?.selected).toBe(true)
})
