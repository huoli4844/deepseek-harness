/** 按发布关系分层排布图谱，分组仅改变展示范围；不依赖 React、网络或图表引擎。 */
import type { FlowCatalog, FlowEdge, FlowNode } from './model.ts'

const COLUMN_GAP = 350
const ROW_GAP = 138
const LEFT = 160
const TOP = 100

/** 图谱画布节点及关系。 */
export interface GraphLayout {
  readonly nodes: readonly (FlowNode & { readonly x: number; readonly y: number })[]
  readonly edges: readonly FlowEdge[]
}

/** 常驻显示相邻层之间的业务关系，其余关系通过悬停读取。 */
export function showAdjacentEdgeLabel(edge: FlowEdge, nodes: readonly GraphLayout['nodes'][number][]): boolean {
  const source = nodes.find(node => node.key === edge.source)
  const target = nodes.find(node => node.key === edge.target)
  return source !== undefined && target !== undefined && target.x - source.x === COLUMN_GAP
    && Math.abs(source.y - target.y) <= ROW_GAP
}

/** 按后台分组投影，补齐关系端点，不编造或删除组内关系。 */
export function selectFlowGroup(catalog: FlowCatalog, groupKey: string): FlowCatalog {
  const group = catalog.groups.find(item => item.key === groupKey)
  if (!group) return catalog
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
  const remaining = new Set(keys), result: string[] = []
  while (remaining.size) {
    // 回环无零入度节点时按后台顺序打断布局依赖，业务连线仍完整保留。
    const next = [...remaining].find(key => incoming.get(key) === 0) ?? remaining.values().next().value
    if (next === undefined) break
    remaining.delete(next); result.push(next)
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
    layer.push(key); layers[rank] = layer
  }
  // 交替参考上下游的排列，降低同层分支之间的连线交叉。
  for (let pass = 0; pass < 4; pass++) {
    const reverse = pass % 2 === 1
    for (const layer of reverse ? [...layers].reverse() : layers) {
      const slots = new Map(layers.flatMap(items => items.map((key, index) => [key, index] as const)))
      const center = (key: string): number => {
        const neighbors = edges.filter(edge => edge.affectsLayout !== false && (reverse ? edge.source === key : edge.target === key))
          .map(edge => slots.get(reverse ? edge.target : edge.source)).filter(value => value !== undefined)
        return neighbors.length ? neighbors.reduce((sum, value) => sum + value, 0) / neighbors.length : slots.get(key) ?? 0
      }
      layer.sort((a, b) => center(a) - center(b))
    }
  }
  return layers
}

/** 主链从左至右，分支在同层上下展开；反馈关系保留且不会形成无限布局。 */
export function layoutFlow(catalog: FlowCatalog): GraphLayout {
  const nodesByKey = new Map(catalog.nodes.map(node => [node.key, node]))
  const edges = [...new Map(catalog.groups.flatMap(group => group.edges)
    .filter(edge => nodesByKey.has(edge.source) && nodesByKey.has(edge.target))
    .map(edge => [edge.key, edge])).values()]
  const layers = layersFor(orderRelations(orderedKeys(catalog), edges), edges)
  const height = Math.max(1, ...layers.map(layer => layer.length))
  const nodes = layers.flatMap((layer, rank) => layer.flatMap((key, index) => {
    const node = nodesByKey.get(key)
    return node ? [{ ...node, x: LEFT + rank * COLUMN_GAP,
      y: TOP + ((height - layer.length) / 2 + index) * ROW_GAP }] : []
  }))
  return { nodes, edges }
}
