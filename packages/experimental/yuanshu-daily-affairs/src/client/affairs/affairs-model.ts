/** 常用办理领域类型：办理类别、权限能力、我的申请与公告行模型；不依赖 React 或网络。 */

/** 常用办理类别。 */
export type AffairsKind = 'requisition' | 'expense' | 'leave'

/** 办理能力状态：可办理、权限受限、接口尚未接入。 */
export type AffairsCapability = 'available' | 'denied' | 'not-connected'

/** 单条我的申请展示行。 */
export interface ApplicationRow {
  readonly id: string
  readonly title: string
  readonly status: string
  readonly statusRaw: string
  readonly summary: string
  readonly meta: string
}

/** 公告展示行，只包含接口已声明字段。 */
export interface NoticeRow {
  readonly id: string
  readonly title: string
  readonly content: string
  readonly effectiveRange: string
  readonly creator: string
}

/** 常用办理卡片模型。 */
export interface AffairsCard {
  readonly kind: AffairsKind
  readonly title: string
  readonly description: string
  readonly capability: AffairsCapability
  readonly statusText: string
  readonly actionLabel: string
}

/** 我的报销单读取结果；归属字段缺失时明确标记，不能把全部单据当成本人单据。 */
export interface ExpenseListResult {
  readonly rows: readonly ApplicationRow[]
  readonly ownershipKnown: boolean
}

/** 常用办理区块的读取状态：加载中、就绪、权限受限与读取失败彼此区分。 */
export type AffairsLoadState<T> =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly value: T }
  | { readonly kind: 'denied' }
  | { readonly kind: 'failure' }
