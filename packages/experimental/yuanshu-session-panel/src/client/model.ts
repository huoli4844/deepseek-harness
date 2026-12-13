/** 面板领域数据：只描述可展示状态，不依赖 React、网络或宿主服务实现。 */

/** 任务显示状态，保留宿主任务的原始取值。 */
export interface PanelTask {
  readonly content: string
  readonly status: 'pending' | 'in_progress' | 'completed'
}

/** 当前会话及其可见子智能体的关系节点。 */
export interface AgentNode {
  readonly id: string
  readonly parentId?: string
  readonly title: string
  readonly running: boolean
}

/** 视图使用的完整快照，未知信息不填充假值。 */
export interface PanelViewModel {
  readonly title: string
  readonly status: string
  readonly running: boolean
  readonly error: string | null
  readonly model: string
  readonly cwd: string
  readonly sessionId: string
  readonly agents: readonly AgentNode[]
  readonly tasks: readonly PanelTask[]
  readonly queued: readonly string[]
  readonly pressure: { readonly used: number; readonly total: number } | null
}
