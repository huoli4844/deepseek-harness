/** 原经营原型数据入口：读取宿主代理的成本参数快照，不接触数据库凭据。 */
import { loadData } from './data-response.ts'

/** 原型引擎所需的数据库投影；具体业务字段由原型适配层校验。 */
export interface CostPrototypeData {
  readonly dataset_code: string
  readonly dataset_version: number
  readonly data_kind: string
  readonly orders: readonly object[]
  readonly customers: Readonly<Record<string, object>>
  readonly products: Readonly<Record<string, object>>
  readonly plants: Readonly<Record<string, object>>
  readonly steps: Readonly<Record<string, readonly object[]>>
  readonly unavailable_fields: readonly string[]
}

/** 获取可核实的原型数据，结构不符时保持页面错误态。 */
export async function loadCostPrototype(signal?: AbortSignal): Promise<CostPrototypeData> {
  const body = await loadData('/yuanshu-hangyu-data/cost/prototype-data', '经营原型数据', signal)
  if (typeof body !== 'object' || body === null || !('orders' in body) || !Array.isArray(body.orders)
    || !('products' in body) || typeof body.products !== 'object' || body.products === null
    || !('customers' in body) || typeof body.customers !== 'object' || body.customers === null
    || !('plants' in body) || typeof body.plants !== 'object' || body.plants === null) {
    throw new Error('航宇经营数据接口返回结构不完整。')
  }
  return body as unknown as CostPrototypeData
}
