/** 成本经营页数据契约：只描述宿主代理返回的稳定字段。 */

/** 单张订单的测算结果。 */
export interface CostOrder {
  readonly order_no: string
  readonly status: string
  readonly customer: string
  readonly product: string
  readonly plant: string
  readonly quantity: number
  readonly unit_price: number
  readonly unit_cost: number
  readonly revenue: number
  readonly estimated_cost: number
  readonly gross_profit: number
  readonly gross_margin: number | null
  readonly due_date: string | null
  readonly cost_items: Readonly<Record<string, number>>
  readonly cost_stages: Readonly<Record<string, number>>
}

/** 双厂经营概览。 */
export interface CostOverview {
  readonly dataset_code: string
  readonly dataset_version: number
  readonly data_kind: string
  readonly as_of_at: string
  readonly driver_set: string
  readonly currency: string
  readonly plants: readonly {
    readonly code: string
    readonly name: string
    readonly annual_capacity: number
    readonly order_count: number
    readonly quantity: number
    readonly revenue: number
    readonly estimated_cost: number
    readonly gross_profit: number
    readonly gross_margin: number | null
  }[]
  readonly orders: readonly CostOrder[]
  readonly totals: Readonly<Record<'quantity' | 'revenue' | 'estimated_cost' | 'gross_profit', number>>
  readonly active_cost_items: Readonly<Record<string, number>>
}
