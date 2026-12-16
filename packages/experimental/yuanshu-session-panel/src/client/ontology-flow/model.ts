/** 本体决策流程只读数据契约；不依赖 React、网络或图表引擎。 */

/** 本体流程中的单个业务节点。 */
export interface OntologyFlowNode {
  readonly id: string
  readonly name: string
  readonly caption?: string
  readonly description?: string
  readonly subtitle?: string
  readonly tables: readonly string[]
  readonly apiName?: string
  readonly path?: string
  readonly x: number
  readonly y: number
}

/** 本体流程中两个节点之间的业务关系。 */
export interface OntologyFlowEdge {
  readonly source: string
  readonly target: string
  readonly label: string
}

/** 一份完整的本体流程定义。 */
export interface OntologyFlow {
  readonly title: string
  readonly focusKey?: string
  readonly nodes: readonly OntologyFlowNode[]
  readonly edges: readonly OntologyFlowEdge[]
}
