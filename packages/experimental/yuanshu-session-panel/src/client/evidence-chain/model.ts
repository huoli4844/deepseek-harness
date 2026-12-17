/** 业务证据链领域模型：定义会话轨迹输入与业务证据、分析、输出阶段的展示结构。 */

/** 证据链所需的会话轨迹快照；仅声明读取到的最小字段，避免依赖轨迹插件包。 */
export interface TrajectorySnapshotLike {
  readonly eventNodes?: readonly unknown[] | undefined
  readonly runningCalls?: readonly unknown[] | undefined
  readonly partial?: { readonly blocks?: readonly unknown[] | undefined } | null | undefined
}

/** 从宿主标准属性取得的会话轨迹选择器 Hook。 */
export type TrajectorySelector = <Selected>(
  selector: (snapshot: TrajectorySnapshotLike) => Selected,
) => Selected

/** 证据检索类别。 */
export type EvidenceCategoryId = 'ontology' | 'sop' | 'dataset'

/** 单个已采用的业务证据项。 */
export interface EvidenceItemView {
  readonly id: string
  readonly title: string
  readonly subtitle: string
  readonly summary: string
}

/** 业务证据检索类别摘要，包含检索候选数量与实际采用项。 */
export interface EvidenceCategoryView {
  readonly id: EvidenceCategoryId
  readonly label: string
  readonly glyph: string
  readonly status: 'running' | 'done'
  readonly statusLabel: string
  readonly candidateCount: number
  readonly adoptedCount: number
  readonly unit: string
  readonly adopted: readonly EvidenceItemView[]
  readonly emptyText: string
}

/** 分析阶段摘要。 */
export interface EvidenceAnalysisView {
  readonly status: 'running' | 'done'
  readonly statusLabel: string
  readonly title: string
  readonly summary: string
  readonly points: readonly string[]
}

/** 输出阶段摘要。 */
export interface EvidenceOutputView {
  readonly status: 'running' | 'done'
  readonly statusLabel: string
  readonly title: string
  readonly summary: string
  readonly body: string
}

/** 一次渲染所需的完整业务证据链视图模型。 */
export interface EvidenceChainView {
  readonly summary: string
  readonly categories: readonly EvidenceCategoryView[]
  readonly analysis?: EvidenceAnalysisView
  readonly output?: EvidenceOutputView
  readonly isEmpty: boolean
  readonly hasRunning: boolean
}

/** 从真实轨迹提取的一次工具调用或运行中工具调用。 */
export interface RawEvidenceCall {
  readonly id: string
  readonly name: string
  readonly args: Readonly<Record<string, unknown>>
  readonly resultText: string
  readonly isError: boolean
  readonly running: boolean
  readonly failure: string
  readonly durationMs?: number
}

/** 当前轮次提取结果。 */
export interface RawEvidenceTurn {
  readonly hasTurn: boolean
  readonly calls: readonly RawEvidenceCall[]
  readonly outputText: string
  readonly outputRunning: boolean
  readonly turnText: string
}
