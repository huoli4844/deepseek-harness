/** 人力业务图谱投影：按分组、搜索和节点数量生成图表规格，不访问网络。 */
import type { ChartSpec, FlowCatalog, FlowEdge, FlowNode } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

const COLUMN_GAP = 350
const ROW_GAP = 138
const LEFT = 160
const TOP = 100

function selectFlowGroup(catalog: FlowCatalog, groupKey: string): FlowCatalog {
  const group = catalog.groups.find(item => item.key === groupKey)
  if (group === undefined) return catalog
  const included = new Set([...group.nodes, ...group.edges.flatMap(edge => [edge.source, edge.target])])
  return { ...catalog, nodes: catalog.nodes.filter(node => included.has(node.key)), groups: [group] }
}

function orderedKeys(catalog: FlowCatalog): string[] {
  const known = new Set(catalog.nodes.map(node => node.key))
  return [...new Set([...catalog.groups.flatMap(group => group.nodes), ...known])].filter(key => known.has(key))
}

function orderRelations(keys: readonly string[], edges: readonly FlowEdge[]): string[] {
  const incoming = new Map(keys.map(key => [key, 0]))
  const outgoing = new Map(keys.map(key => [key, [] as string[]]))
  for (const edge of edges) {
    if (edge.affectsLayout === false || edge.source === edge.target) continue
    incoming.set(edge.target, (incoming.get(edge.target) ?? 0) + 1)
    outgoing.get(edge.source)?.push(edge.target)
  }
  const remaining = new Set(keys)
  const result: string[] = []
  while (remaining.size > 0) {
    const next = [...remaining].find(key => incoming.get(key) === 0) ?? remaining.values().next().value
    if (next === undefined) break
    remaining.delete(next)
    result.push(next)
    for (const target of outgoing.get(next) ?? []) {
      if (remaining.has(target)) incoming.set(target, (incoming.get(target) ?? 0) - 1)
    }
  }
  return result
}

function layersFor(order: readonly string[], edges: readonly FlowEdge[]): string[][] {
  const positions = new Map(order.map((key, index) => [key, index]))
  const ranks = new Map<string, number>()
  const layers: string[][] = []
  for (const key of order) {
    const parents = edges.filter(edge => edge.target === key && edge.affectsLayout !== false
      && (positions.get(edge.source) ?? Infinity) < (positions.get(key) ?? 0))
    const rank = Math.max(0, ...parents.map(edge => (ranks.get(edge.source) ?? 0) + 1))
    ranks.set(key, rank)
    const layer = layers[rank] ?? []
    layer.push(key)
    layers[rank] = layer
  }
  for (let pass = 0; pass < 4; pass++) {
    const reverse = pass % 2 === 1
    for (const layer of reverse ? [...layers].reverse() : layers) {
      const slots = new Map(layers.flatMap(items => items.map((key, index) => [key, index] as const)))
      const center = (key: string): number => {
        const neighbors = edges.filter(edge => edge.affectsLayout !== false
          && (reverse ? edge.source === key : edge.target === key))
          .map(edge => slots.get(reverse ? edge.target : edge.source)).filter(value => value !== undefined)
        return neighbors.length > 0 ? neighbors.reduce((sum, value) => sum + value, 0) / neighbors.length : slots.get(key) ?? 0
      }
      layer.sort((a, b) => center(a) - center(b))
    }
  }
  return layers
}

function layoutFlow(catalog: FlowCatalog): { readonly nodes: readonly (FlowNode & { readonly x: number; readonly y: number })[]
  readonly edges: readonly FlowEdge[] } {
  const nodesByKey = new Map(catalog.nodes.map(node => [node.key, node]))
  const edges = [...new Map(catalog.groups.flatMap(group => group.edges)
    .filter(edge => nodesByKey.has(edge.source) && nodesByKey.has(edge.target))
    .map(edge => [edge.key, edge])).values()]
  const layers = layersFor(orderRelations(orderedKeys(catalog), edges), edges)
  const height = Math.max(1, ...layers.map(layer => layer.length))
  const nodes = layers.flatMap((layer, rank) => layer.flatMap((key, index) => {
    const node = nodesByKey.get(key)
    return node === undefined ? [] : [{ ...node, x: LEFT + rank * COLUMN_GAP,
      y: TOP + ((height - layer.length) / 2 + index) * ROW_GAP }]
  }))
  return { nodes, edges }
}

function showAdjacentEdgeLabel(edge: FlowEdge, nodes: readonly (FlowNode & { readonly x: number; readonly y: number })[]): boolean {
  const source = nodes.find(node => node.key === edge.source)
  const target = nodes.find(node => node.key === edge.target)
  return source !== undefined && target !== undefined && target.x - source.x === COLUMN_GAP
    && Math.abs(source.y - target.y) <= ROW_GAP
}

/** 图谱中可点击的节点。 */
export type HrFlowNodeView = FlowNode & { readonly x: number; readonly y: number }

/** 图谱渲染结果。 */
export interface HrFlowGraph {
  readonly spec: Extract<ChartSpec, { kind: 'business-flow' }> | undefined
  readonly nodes: readonly HrFlowNodeView[]
  readonly edges: readonly FlowEdge[]
}

/** 默认分组优先主流程，其次首个分组；未知分组回退到可用分组。 */
export function hrFlowGroupKey(catalog: FlowCatalog, current: string): string {
  if (catalog.groups.some(group => group.key === current)) return current
  return catalog.groups.find(group => group.key === 'main')?.key ?? catalog.groups[0]?.key ?? ''
}

/**
 * 生成当前分组与搜索范围内的图谱规格。
 * @param catalog - 已校验的业务流程目录。
 * @param nodeTotals - 节点键到业务记录数量的映射。
 * @param groupKey - 当前展示的流程分组。
 * @param query - 节点搜索关键字。
 * @param zoom - 画布缩放比例。
 * @param selectedKey - 当前选中的节点键。
 * @returns 图表规格、可点击节点与可见关系。
 */
export function hrFlowGraph(catalog: FlowCatalog, nodeTotals: Readonly<Record<string, number>>,
  groupKey: string, query: string, zoom: number, selectedKey: string): HrFlowGraph {
  const graph = layoutFlow(selectFlowGroup(catalog, hrFlowGroupKey(catalog, groupKey)))
  const keyword = query.trim().toLowerCase()
  const nodes: HrFlowNodeView[] = graph.nodes
    .filter(node => keyword === ''
      || `${node.label} ${node.caption ?? ''} ${node.description ?? ''}`.toLowerCase().includes(keyword))
    .map((node) => {
      const total = nodeTotals[node.key]
      return total === undefined ? node : { ...node, caption: `• 共 ${total} 条` }
    })
  const visible = new Set(nodes.map(node => node.key))
  const edges = graph.edges.filter(edge => visible.has(edge.source) && visible.has(edge.target))
  if (nodes.length === 0) return { spec: undefined, nodes, edges }
  return {
    nodes,
    edges,
    spec: {
      kind: 'business-flow', title: catalog.title, zoom, render: 'svg',
      nodes: nodes.map(node => ({ key: node.key, label: node.label,
        ...(node.caption === undefined ? {} : { caption: node.caption }),
        ...(node.icon === undefined ? {} : { icon: node.icon }),
        x: node.x, y: node.y, selected: node.key === selectedKey })),
      edges: edges.map(edge => ({ key: edge.key, source: edge.source, target: edge.target,
        ...(edge.label === undefined ? {} : { label: edge.label }),
        ...(edge.condition === undefined ? {} : { condition: edge.condition }),
        showLabel: edge.label !== undefined && (nodes.length <= 15 || showAdjacentEdgeLabel(edge, nodes)),
        highlight: selectedKey !== '' && (edge.source === selectedKey || edge.target === selectedKey) })),
    },
  }
}
