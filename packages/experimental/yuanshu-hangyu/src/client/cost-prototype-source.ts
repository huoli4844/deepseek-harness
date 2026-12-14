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

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isObjectArray(value: unknown): value is readonly object[] {
  return Array.isArray(value) && value.every(isRecord)
}

function isObjectRecord(value: unknown): value is Readonly<Record<string, object>> {
  return isRecord(value) && Object.values(value).every(isRecord)
}

function isObjectArrayRecord(value: unknown): value is Readonly<Record<string, readonly object[]>> {
  return isRecord(value) && Object.values(value).every(isObjectArray)
}

function isStringArray(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function isCostPrototypeData(value: unknown): value is CostPrototypeData {
  return isRecord(value)
    && typeof value.dataset_code === 'string'
    && typeof value.dataset_version === 'number'
    && typeof value.data_kind === 'string'
    && isObjectArray(value.orders)
    && isObjectRecord(value.customers)
    && isObjectRecord(value.products)
    && isObjectRecord(value.plants)
    && isObjectArrayRecord(value.steps)
    && isStringArray(value.unavailable_fields)
}

/** 获取可核实的原型数据，结构不符时保持页面错误态。 */
export async function loadCostPrototype(signal?: AbortSignal): Promise<CostPrototypeData> {
  const body = await loadData('/yuanshu-hangyu-data/cost/prototype-data', '经营原型数据', signal)
  if (!isCostPrototypeData(body)) {
    throw new Error('航宇经营数据接口返回结构不完整。')
  }
  return body
}
