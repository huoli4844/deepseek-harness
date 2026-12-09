/** 流程引导的宿主模型：区分写入事实与建议，不依赖 React、网络或模型推断。 */
/** 只有宿主收到明确成功回执后才能发布的业务事件。 */
export interface BusinessSuccess {
  readonly id: string
  readonly session: string
  readonly method: string
  readonly path: string
  readonly title: string
  readonly recordId: string
  readonly receiptField?: string
  readonly pathParams: Readonly<Record<string, string>>
}
/** 已匹配的流程环节；单据类型来自后台节点正式表绑定。 */
export interface FlowBinding {
  readonly flowKey: string
  readonly nodeKey: string
  readonly tables: readonly string[]
  readonly revision?: number
  readonly suggestions?: readonly unknown[]
}
/** 后台上下文的保守投影；不把候选步骤提升为可执行操作。 */
export interface GuideResult {
  readonly state: 'observed' | 'partial_or_unknown' | 'unknown' | 'ambiguous'
  readonly flowKey?: string
  readonly revision?: unknown
  readonly nodeKey?: string
  readonly recordId?: string
  readonly observation?: unknown
  readonly truncated?: boolean
  readonly records?: readonly unknown[]
  readonly links?: readonly unknown[]
  readonly candidates?: readonly unknown[]
  readonly reason?: string
}
