/** 定义 OWL 图谱投影和查看条件，不依赖 React 或图表引擎。 */

/** 企业本体中的实体类别。 */
export type Category = 'process' | 'object' | 'state'

/** 节点与关系使用同一份投影内的数组下标。 */
export interface EnterpriseGraph {
  readonly title: string
  readonly nodes: readonly { readonly label: string; readonly category: Category; readonly x: number; readonly y: number }[]
  readonly edges: readonly { readonly source: number; readonly target: number; readonly label: string }[]
}

/** 被触发的本体决策流程子图：节点名称与按名称连接的关系。 */
export interface FlowSubgraph {
  readonly nodes: readonly string[]
  readonly edges: readonly { readonly source: string; readonly target: string }[]
}
