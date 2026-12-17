/** 定义面板实时本体展示数据，不依赖 React、宿主会话或网络。 */
import type { FlowSubgraph } from '../ontology/model.ts'

/** 面板与图谱共享的一次运行快照。 */
export interface OntologyActivity {
  readonly phase: 'idle' | 'running' | 'settled'
  readonly activeNodes: ReadonlySet<number> | undefined
  readonly metrics: readonly string[]
  /** 当前轮次命中的本体流程节点名称。 */
  readonly entities: readonly string[]
  /** 被触发的本体决策流程路径，首项为流程标题，随后为命中节点。 */
  readonly paths: readonly (readonly string[])[]
  /** 被触发的本体决策流程子图，用于三维图谱呈现节点连接关系。 */
  readonly flowGraph: FlowSubgraph
  /** 当前对话触发激活的本体决策流程数量；流程目录尚未加载时为 undefined。 */
  readonly flowCount?: number | undefined
}

/** 统计智能体调用数量所需的会话轨迹快照字段。 */
export interface ActivityTrajectorySnapshot {
  readonly eventNodes?: readonly unknown[] | undefined
  readonly runningCalls?: readonly unknown[] | undefined
}

/** 从宿主标准属性取得的会话轨迹选择器 Hook。 */
export type ActivityTrajectorySelector = <Selected>(
  selector: (snapshot: ActivityTrajectorySnapshot) => Selected,
) => Selected
