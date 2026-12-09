/** 制造运营概览契约，字段来自航宇本地 Python API。 */

/** 演示数据集制造视图。 */
export interface ManufacturingScenario {
  readonly dataset_code: string
  readonly dataset_version: number
  readonly data_kind: 'simulation'
  readonly as_of_at: string
  readonly domain: string
  readonly source_sha256: string
  readonly payload: Readonly<Record<string, unknown>>
}

export interface ManufacturingOverview {
  readonly dataset_code: string
  readonly dataset_version: number
  readonly data_kind: string
  readonly as_of_at: string
  readonly counts: Readonly<Record<
    'orders' | 'work_orders' | 'operations' | 'equipment' | 'rules' | 'knowledge' | 'events' | 'order_quantity' | 'work_order_quantity', number
  >>
  readonly work_order_status: Readonly<Record<string, number>>
  readonly equipment_status: Readonly<Record<string, number>>
  readonly orders: readonly {
    readonly code: string
    readonly product: string
    readonly status: string
    readonly quantity: number
    readonly remark: string
  }[]
  readonly work_orders: readonly {
    readonly code: string
    readonly status: string
    readonly quantity: number
    readonly workshop: string
    readonly priority: string
    readonly order_code: string
  }[]
  readonly equipment: readonly {
    readonly code: string
    readonly name: string
    readonly type: string
    readonly status: string
    readonly workshop: string
  }[]
  readonly rules: readonly {
    readonly code: string
    readonly kind: string
    readonly description: string
    readonly trigger_count: number
  }[]
  readonly knowledge: readonly {
    readonly code: string
    readonly category: string
    readonly title: string
    readonly detail_level: string
    readonly cited_count: number
  }[]
  readonly events: readonly {
    readonly code: string
    readonly type: string
    readonly title: string
    readonly description: string
    readonly severity: string
    readonly source: string | null
  }[]
}

/** 订单详情接口中的工序事实。 */
export interface ManufacturingOperation {
  readonly code: string
  readonly sequence: number
  readonly process: string
  readonly status: string
  readonly quantity: number
  readonly work_center: string
  readonly equipment_code: string | null
  readonly plan_start: string | null
  readonly plan_end: string | null
}

/** 订单下的工单与工序明细。 */
export interface ManufacturingOrderDetail {
  readonly dataset_code: string
  readonly dataset_version: number
  readonly data_kind: string
  readonly as_of_at: string
  readonly order: {
    readonly code: string
    readonly status: string
    readonly product: string
    readonly quantity: number
    readonly due_date: string | null
    readonly remark: string
    readonly work_order_count: number
    readonly operation_count: number
  }
  readonly work_orders: readonly {
    readonly code: string
    readonly order_code: string
    readonly status: string
    readonly product: string
    readonly quantity: number
    readonly workshop: string
    readonly priority: string
    readonly plan_start: string | null
    readonly plan_end: string | null
    readonly operation_count: number
    readonly operations: readonly ManufacturingOperation[]
  }[]
}

/** 按服务端先排序再分页的订单列表。 */
export interface ManufacturingOrderPage {
  readonly dataset_code: string
  readonly dataset_version: number
  readonly data_kind: string
  readonly as_of_at: string
  readonly page: number
  readonly page_size: number
  readonly total: number
  readonly items: readonly {
    readonly code: string
    readonly status: string
    readonly product: string
    readonly quantity: number
    readonly due_date: string | null
    readonly remark: string
    readonly work_order_count: number
    readonly operation_count: number
  }[]
}
