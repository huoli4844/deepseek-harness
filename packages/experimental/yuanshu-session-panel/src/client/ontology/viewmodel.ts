/** 将本体投影、搜索和模拟激活转为图表数据，不依赖 React 或网络。 */
import type { ChartSpec } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import type { Category, EnterpriseGraph, FlowSubgraph } from './model.ts'
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'

/** 附加对话激活流程节点后的图谱与对应节点编号。 */
export interface ActivatedGraph {
  readonly graph: EnterpriseGraph
  readonly ids: ReadonlySet<number>
  readonly labels: readonly string[]
}

function labelHash(label: string): number {
  let hash = 2166136261
  for (let index = 0; index < label.length; index += 1) {
    hash ^= label.charCodeAt(index)
    hash = Math.imul(hash, 16777619) >>> 0
  }
  return hash / 0xffffffff
}

/**
 * 把被触发的本体流程子图并入企业图谱用于三维显示与高亮：已有同名节点时复用，否则按名称追加确定位置的对象节点，并保留流程关系连线。
 * @param graph - 企业本体图谱。
 * @param names - 当前对话激活的流程节点名称。
 * @param subgraph - 被触发的本体决策流程子图，包含用于连线的节点名称与关系。
 * @returns 合并后的图谱、需要高亮的节点编号与去重后的名称。
 */
export function activateFlowNodes(
  graph: EnterpriseGraph, names: readonly string[], subgraph?: FlowSubgraph,
): ActivatedGraph {
  const labels: string[] = []
  const ids = new Set<number>()
  const byLabel = new Map<string, number>()
  for (const [id, node] of graph.nodes.entries()) byLabel.set(node.label.trim(), id)
  const nodes = [...graph.nodes]
  const addNode = (raw: string, active: boolean): number | undefined => {
    const label = raw.trim()
    if (label === '') return undefined
    let id = byLabel.get(label)
    if (id === undefined) {
      id = nodes.length
      const angle = labelHash(label) * Math.PI * 2
      const radius = 140 + (id % 4) * 30
      nodes.push({
        label, category: 'object',
        x: Math.round(Math.cos(angle) * radius), y: Math.round(Math.sin(angle) * radius),
      })
      byLabel.set(label, id)
    }
    if (active && !labels.includes(label)) {
      labels.push(label)
      ids.add(id)
    }
    return id
  }
  for (const name of subgraph?.nodes ?? []) addNode(name, false)
  for (const name of names) addNode(name, true)
  const added: { readonly source: number; readonly target: number; readonly label: string }[] = []
  if (subgraph && subgraph.edges.length > 0) {
    const seenEdges = new Set(graph.edges.map(edge => `${edge.source}-${edge.target}`))
    for (const edge of subgraph.edges) {
      const source = byLabel.get(edge.source.trim())
      const target = byLabel.get(edge.target.trim())
      if (source === undefined || target === undefined || source === target) continue
      const key = `${source}-${target}`
      if (seenEdges.has(key)) continue
      seenEdges.add(key)
      added.push({ source, target, label: '' })
    }
  }
  const edges = added.length > 0 ? [...graph.edges, ...added] : graph.edges
  const changed = nodes.length !== graph.nodes.length || edges !== graph.edges
  return { graph: changed ? { ...graph, nodes, edges } : graph, ids, labels }
}

/**
 * 模拟视图与筛选项共享的三种实体类别。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 实体类别键与当前语言标签。
 */
export function categoriesFor(
  t: SessionPanelText = defaultSessionPanelText,
): readonly { readonly key: Category; readonly label: string }[] {
  return [
    { key: 'process', label: t('ontology.category.process') },
    { key: 'object', label: t('ontology.category.object') },
    { key: 'state', label: t('ontology.category.state') },
  ]
}

/** 默认中文类别列表，保持既有纯函数调用与测试兼容。 */
export const categories = categoriesFor()

/** 选取中心实体和少量直接业务邻居组成一次模拟激活。 */
export function simulateActivation(graph: EnterpriseGraph, seed: number): ReadonlySet<number> {
  if (!graph.nodes[seed]) return new Set()
  const related = new Set([seed])
  for (const edge of graph.edges) {
    // 这两类关系来自企业本体数据，不属于界面文案。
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

/**
 * 根据名称与类别筛选节点，并保留可见节点之间的关系。
 * @param graph - 企业本体图谱。
 * @param active - 高亮节点集合。
 * @param visible - 可见节点类别。
 * @param query - 节点名称搜索词。
 * @param showLabels - 是否显示节点标签。
 * @param zoom - 缩放倍数。
 * @param autoRotate - 是否自动旋转。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 企业本体图谱图表规格。
 */
export function graphSpec(graph: EnterpriseGraph, active: ReadonlySet<number>,
  visible: ReadonlySet<Category>, query: string, showLabels: boolean,
  zoom: number, autoRotate = true,
  t: SessionPanelText = defaultSessionPanelText): Extract<ChartSpec, { kind: 'ontology-graph' }> {
  const keyword = query.trim().toLocaleLowerCase()
  const matches = new Set<number>()
  const nodes = graph.nodes.flatMap((node, id) => {
    if (!visible.has(node.category) || !node.label.toLocaleLowerCase().includes(keyword)) return []
    matches.add(id)
    return [{ ...node, id, active: active.has(id) }]
  })
  const edges = graph.edges.filter(edge => matches.has(edge.source) && matches.has(edge.target))
    .map(edge => ({ ...edge, active: active.has(edge.source) || active.has(edge.target) }))
  return { kind: 'ontology-graph', title: t('ontology.graph.title'), nodes, edges, showLabels, zoom, mode: '3d', autoRotate }
}
