/** 业务流程图谱的只读数据契约；不依赖网络、React 或图表引擎。 */

/** 后台返回的可见流程。 */
export interface FlowSummary {
  readonly key: string
  readonly title: string
  readonly subtitle?: string
  readonly nodeCount?: number
}

/** 当前用户可见的业务节点。 */
export interface FlowNode {
  readonly key: string
  readonly label: string
  readonly caption?: string
  readonly description?: string
  readonly icon?: string
  readonly tables?: readonly string[]
}

/** 后台发布的有向业务关系。 */
export interface FlowEdge {
  readonly key: string
  readonly source: string
  readonly target: string
  readonly label?: string
  readonly condition?: string
  readonly requirement?: string
  readonly affectsLayout?: boolean
}

/** 节点分组及关系集合。 */
export interface FlowGroup {
  readonly key: string
  readonly label?: string
  readonly nodes: readonly string[]
  readonly edges: readonly FlowEdge[]
}

/** 当前发布版本的图谱。 */
export interface FlowCatalog {
  readonly key: string
  readonly title: string
  readonly subtitle?: string
  readonly revision?: number
  readonly nodes: readonly FlowNode[]
  readonly groups: readonly FlowGroup[]
}
