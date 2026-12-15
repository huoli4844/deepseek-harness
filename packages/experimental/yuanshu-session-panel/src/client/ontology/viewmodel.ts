/** 将本体投影、搜索和模拟激活转为图表数据，不依赖 React 或网络。 */
import type { ChartSpec } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import type { Category, EnterpriseGraph } from './model.ts'

/** 模拟视图与筛选项共享的三种实体类别。 */
export const categories: readonly { readonly key: Category; readonly label: string }[] = [
  { key: 'process', label: '过程' }, { key: 'object', label: '对象' }, { key: 'state', label: '状态' },
]

/** 选取中心实体和少量直接业务邻居组成一次模拟激活。 */
export function simulateActivation(graph: EnterpriseGraph, seed: number): ReadonlySet<number> {
  if (!graph.nodes[seed]) return new Set()
  const related = new Set([seed])
  for (const edge of graph.edges) {
    if (edge.label === '泛化 / 特化' || edge.label === '类 / 实例') continue
    if (edge.source === seed) related.add(edge.target)
    if (edge.target === seed) related.add(edge.source)
    if (related.size >= 8) break
  }
  return related
}

/** 初次打开时用航宇制造过程演示真实节点间的关系。 */
export function defaultSeed(graph: EnterpriseGraph): number {
  const index = graph.nodes.findIndex(node => /^C3\s/u.test(node.label))
  return index >= 0 ? index : graph.nodes.findIndex(node => node.category === 'process')
}

/** 根据名称与类别筛选节点，并保留可见节点之间的关系。 */
export function graphSpec(graph: EnterpriseGraph, active: ReadonlySet<number>,
  visible: ReadonlySet<Category>, query: string, showLabels: boolean,
  zoom: number): Extract<ChartSpec, { kind: 'ontology-graph' }> {
  const keyword = query.trim().toLocaleLowerCase()
  const matches = new Set<number>()
  const nodes = graph.nodes.flatMap((node, id) => {
    if (!visible.has(node.category) || !node.label.toLocaleLowerCase().includes(keyword)) return []
    matches.add(id)
    return [{ ...node, id, active: active.has(id) }]
  })
  const edges = graph.edges.filter(edge => matches.has(edge.source) && matches.has(edge.target))
    .map(edge => ({ ...edge, active: active.has(edge.source) && active.has(edge.target) }))
  return { kind: 'ontology-graph', title: '企业本体图谱', nodes, edges, showLabels, zoom }
}
