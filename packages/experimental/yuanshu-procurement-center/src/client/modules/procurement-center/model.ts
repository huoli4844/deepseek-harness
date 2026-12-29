/** 采购中心领域数据：描述已核实的台账及订单字段，不依赖网络、React 或界面文案。 */

/** 当前查询范围；关键词由后台检索，交付关注项在完整结果上计算。 */
/** 采购中心本地文案调用契约；只承载显示参数，不绑定工作台页面或路由类型。 */
export type ProcurementT = (key: string, params?: Readonly<Record<string, unknown>>) => string

export interface ProcurementQuery {
  readonly keyword: string
  readonly focus: 'all' | 'overdue' | 'undated'
}

/** 云端采购订单列表中的正式字段，缺失值保持未知。 */
export interface PurchaseOrder {
  readonly id: string
  readonly code: string
  readonly supplier: string
  readonly amount: number | undefined
  readonly orderDate: string
  readonly promisedDate: string
  readonly overdue: boolean | undefined
  readonly delayDays: number | undefined
}

/** 单个模块的读取结果，拒绝与故障不当作零值。 */
export type ReadResult<T> =
  | { readonly state: 'ready'; readonly data: T }
  | { readonly state: 'denied' | 'failure' }

/** 台账全局汇总，按接口定义保留原单位；一致性异常项由解析层剔除。 */
export interface LedgerSummary {
  readonly orderCount: number | undefined
  readonly orderAmount: number | undefined
  readonly pendingRequests: number | undefined
  readonly receivedAmount: number | undefined
  readonly paidAmount: number | undefined
  readonly pendingPayment: number | undefined
  readonly inconsistent: boolean
}

/** 完整订单查询结果，不允许将一页数据当作全量。 */
export interface OrderCollection {
  readonly items: readonly PurchaseOrder[]
  readonly total: number
}

/** 统计与订单分别授权、分别降级。 */
export interface ProcurementSnapshot {
  readonly ledger: ReadResult<LedgerSummary>
  readonly orders: ReadResult<OrderCollection>
}

/** 订单排序在分页之前执行，复用公共表格的排序语义。 */
export interface OrderSort {
  readonly key: string
  readonly direction: 'asc' | 'desc'
}

/** 供应商采购额分布；比例只在完整、金额已知的集合中计算。 */
export interface SupplierExposure {
  readonly name: string
  readonly amount: number
  readonly count: number
  readonly share: number
}

/** 跨页签定位台账的路由：一级页签、子页签以及可选的搜索和状态筛选。 */
export interface ProcurementLedgerRoute {
  readonly tab: 'sourcing' | 'orders' | 'suppliers'
  readonly sub: string
  readonly query?: string
  readonly status?: string
  readonly statusLabel?: string
}

/** 带自增序号的台账定位目标；序号变化时目标台账按新条件重新定位。 */
export interface ProcurementLedgerTarget extends ProcurementLedgerRoute {
  readonly nonce: number
}
