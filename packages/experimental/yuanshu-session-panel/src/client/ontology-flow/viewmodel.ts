/** 将本体流程文件转换为共享业务流程图谱与画布几何；只做投影，不发起请求或改写业务数据。 */
import type { ChartSpec } from '@deepseek-ai/dsh-yuanshu-doclib/client'
import type { OntologyFlow, OntologyFlowEdge, OntologyFlowNode } from './model.ts'

const CARD_HALF_WIDTH = 122
const CARD_HALF_HEIGHT = 32
const GRAPH_PADDING = 56
const GRAPH_LEFT_PADDING = 130
const COORD_SCALE = 1.15
const EMPTY_SIZE = { width: 900, height: 570 } as const

const ICON_RULES: readonly (readonly [RegExp, string])[] = [
  [/库存|库位|仓库/, 'database'],
  [/台账|清单|目录/, 'list'],
  [/供应承诺|承诺/, 'clock'],
  [/入库|出库|仓储/, 'download'],
  [/付款/, 'file-input'],
  [/发票传递|传递/, 'files'],
  [/检验|质量|验收|评审|审核/, 'circle-check'],
  [/到货|交付|运输|物流|发运|外协/, 'send'],
  [/请购|申请/, 'file-add'],
  [/订单|合同|发票|凭证|单据|报价|方案|计划|任务|项目/, 'file-text'],
  [/人员|员工|客户|供应商|责任人|角色|用户/, 'user'],
]

/**
 * 根据节点名称、接口名与数据表推断共享图表支持的业务图标键。
 * @param node - 本体节点。
 * @returns `business-flow` 图表可渲染的图标键。
 */
export function ontologyNodeIcon(node: OntologyFlowNode): string {
  const text = `${node.name} ${node.caption ?? ''} ${node.apiName ?? ''} ${node.tables.join(' ')}`
  for (const [pattern, icon] of ICON_RULES) {
    if (pattern.test(text)) return icon
  }
  return 'file-text'
}

function nodeCaption(node: OntologyFlowNode): string | undefined {
  const text = node.subtitle ?? node.caption
  return text === undefined || text === '' ? undefined : `• ${text}`
}

function matchesQuery(node: OntologyFlowNode, query: string): boolean {
  if (query === '') return true
  const haystack = `${node.name} ${node.subtitle ?? ''} ${node.caption ?? ''} ${node.description ?? ''}`
    + ` ${node.apiName ?? ''} ${node.tables.join(' ')}`
  return haystack.toLowerCase().includes(query.toLowerCase())
}

/**
 * 按搜索词筛选节点并保留两端都可见的关系。
 * @param flow - 原始本体流程。
 * @param query - 搜索关键词。
 * @returns 只包含匹配节点与可见关系的流程。
 */
export function filterOntologyFlow(flow: OntologyFlow, query: string): OntologyFlow {
  const keyword = query.trim()
  if (keyword === '') return flow
  const nodes = flow.nodes.filter(node => matchesQuery(node, keyword))
  const keys = new Set(nodes.map(node => node.id))
  const edges = flow.edges.filter(edge => keys.has(edge.source) && keys.has(edge.target))
  return { ...flow, nodes, edges }
}

function nodeBounds(nodes: readonly OntologyFlowNode[]): {
  readonly minX: number
  readonly maxX: number
  readonly minY: number
  readonly maxY: number
} {
  const first = nodes[0]
  if (first === undefined) return { minX: 0, maxX: 0, minY: 0, maxY: 0 }
  let minX = first.x, maxX = first.x, minY = first.y, maxY = first.y
  for (const node of nodes) {
    minX = Math.min(minX, node.x)
    maxX = Math.max(maxX, node.x)
    minY = Math.min(minY, node.y)
    maxY = Math.max(maxY, node.y)
  }
  return { minX, maxX, minY, maxY }
}

function projectNode(node: OntologyFlowNode, bounds: ReturnType<typeof nodeBounds>): { readonly x: number; readonly y: number } {
  return {
    x: Math.round((node.x - bounds.minX) * COORD_SCALE) + CARD_HALF_WIDTH + GRAPH_LEFT_PADDING,
    y: Math.round((node.y - bounds.minY) * COORD_SCALE) + CARD_HALF_HEIGHT + GRAPH_PADDING,
  }
}

/**
 * 把本体流程投影为共享业务流程图谱；节点坐标按网格比例展开并平移到带留白的逻辑画布，缩放由外层视口统一处理。
 * @param flow - 已校验的本体流程。
 * @param selectedId - 当前选中的节点 id。
 * @param highlightedIds - 当前轮次对话命中的节点 id 集合，与选中节点一起高亮。
 * @returns `business-flow` 规格；流程没有节点时返回 null。
 */
export function ontologyFlowSpec(
  flow: OntologyFlow, selectedId: string | undefined,
  highlightedIds?: ReadonlySet<string>,
): Extract<ChartSpec, { kind: 'business-flow' }> | null {
  if (flow.nodes.length === 0) return null
  const bounds = nodeBounds(flow.nodes)
  const ids = new Set(flow.nodes.map(node => node.id))
  const activeIds = new Set(highlightedIds ?? [])
  if (selectedId !== undefined) activeIds.add(selectedId)
  return {
    kind: 'business-flow',
    title: flow.title,
    zoom: 1,
    render: 'svg',
    nodes: flow.nodes.map((node) => {
      const position = projectNode(node, bounds)
      return {
        key: node.id,
        label: node.name,
        ...(nodeCaption(node) === undefined ? {} : { caption: nodeCaption(node) }),
        icon: ontologyNodeIcon(node),
        x: position.x,
        y: position.y,
        selected: activeIds.has(node.id),
      }
    }),
    edges: flow.edges
      .filter((edge): edge is OntologyFlowEdge => ids.has(edge.source) && ids.has(edge.target))
      .map((edge, index) => ({
        key: `${edge.source}-${edge.target}-${index}`,
        source: edge.source,
        target: edge.target,
        label: edge.label.slice(0, 160),
        showLabel: true,
        highlight: activeIds.has(edge.source) || activeIds.has(edge.target),
      })),
  }
}

/**
 * 计算承载全部节点卡片和关系所需的逻辑画布尺寸，与共享 SVG 图谱布局保持一致。
 * @param flow - 已校验的本体流程。
 * @returns 逻辑画布宽度与高度。
 */
export function ontologyGraphSize(flow: OntologyFlow): { readonly width: number; readonly height: number } {
  if (flow.nodes.length === 0) return EMPTY_SIZE
  const bounds = nodeBounds(flow.nodes)
  let maxX = 0
  let maxY = 0
  for (const node of flow.nodes) {
    const position = projectNode(node, bounds)
    maxX = Math.max(maxX, position.x)
    maxY = Math.max(maxY, position.y)
  }
  return {
    width: maxX + CARD_HALF_WIDTH + GRAPH_PADDING,
    height: maxY + CARD_HALF_HEIGHT + GRAPH_PADDING,
  }
}

/**
 * 根据视口大小计算自适应缩放比例，保证完整图谱留在视口内。
 * @param width - 视口宽度。
 * @param height - 视口高度。
 * @param graphWidth - 逻辑画布宽度。
 * @param graphHeight - 逻辑画布高度。
 * @param margin - 视口四周留白。
 * @returns 介于 0.25 与 1 之间的缩放比例。
 */
export function fitOntologyScale(
  width: number, height: number, graphWidth: number, graphHeight: number, margin = 18,
): number {
  if (width <= 0 || height <= 0 || graphWidth <= 0 || graphHeight <= 0) return 1
  const availableWidth = Math.max(1, width - margin * 2)
  const availableHeight = Math.max(1, height - margin * 2)
  return Math.max(0.25, Math.min(1, availableWidth / graphWidth, availableHeight / graphHeight))
}
