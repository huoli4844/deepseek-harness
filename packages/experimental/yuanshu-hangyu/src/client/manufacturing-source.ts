/** 制造运营页唯一数据入口：通过插件宿主读取本地 Python 服务。 */
import type { ManufacturingOrderDetail, ManufacturingOrderPage, ManufacturingOverview, ManufacturingScenario } from './manufacturing-model.ts'
import { loadData } from './data-response.ts'

const PAGE_DOMAINS = ['orders', 'work-orders', 'operations', 'equipment', 'materials',
  'workstations', 'bins', 'rules', 'knowledge', 'ontology', 'schedule', 'process-draft',
  'events', 'actions', 'metrics'] as const

/** 一次读取原型页面所用场景域，避免逐页请求造成版本和连接数抖动。 */
export async function loadManufacturingScenarios(signal?: AbortSignal): Promise<readonly ManufacturingScenario[]> {
  const body = await loadData(`/yuanshu-hangyu-data/manufacturing/scenarios?domains=${PAGE_DOMAINS.join(',')}`,
    '制造场景', signal)
  if (typeof body !== 'object' || body === null || !('data_kind' in body)
    || body.data_kind !== 'simulation' || !('dataset_version' in body)
    || typeof body.dataset_version !== 'number' || !('dataset_code' in body)
    || typeof body.dataset_code !== 'string' || !('as_of_at' in body)
    || typeof body.as_of_at !== 'string' || !('items' in body)
    || !Array.isArray(body.items) || body.items.length !== PAGE_DOMAINS.length) {
    throw new Error('制造场景批量接口返回结构不完整。')
  }
  const envelope = body as { readonly dataset_code: string
    readonly dataset_version: number
    readonly data_kind: 'simulation'
    readonly as_of_at: string
    readonly items: readonly unknown[] }
  return envelope.items.map((item: unknown, index: number) => {
    if (typeof item !== 'object' || item === null || !('domain' in item)
      || item.domain !== PAGE_DOMAINS[index] || !('payload' in item)
      || typeof item.payload !== 'object' || item.payload === null
      || !('source_sha256' in item) || typeof item.source_sha256 !== 'string') {
      throw new Error('制造场景域与请求不一致。')
    }
    return { dataset_code: envelope.dataset_code, dataset_version: envelope.dataset_version,
      data_kind: envelope.data_kind, as_of_at: envelope.as_of_at, domain: item.domain as string,
      source_sha256: item.source_sha256,
      payload: item.payload as Readonly<Record<string, unknown>> }
  })
}

/** 读取已登记的场景快照，校验版本和模拟数据标识。 */
export async function loadManufacturingScenario(domain: 'schedule' | 'metrics', signal?: AbortSignal): Promise<ManufacturingScenario> {
  const body = await loadData(`/yuanshu-hangyu-data/manufacturing/scenarios/${domain}`, `${domain} 场景`, signal)
  if (typeof body !== 'object' || body === null || !('domain' in body) || body.domain !== domain
    || !('data_kind' in body) || body.data_kind !== 'simulation'
    || !('payload' in body) || typeof body.payload !== 'object' || body.payload === null
    || !('dataset_version' in body) || typeof body.dataset_version !== 'number') {
    throw new Error('制造场景接口返回结构不完整。')
  }
  return body as ManufacturingScenario
}

/** 读取同一版本的订单、工单、设备、知识和事件。 */
export async function loadManufacturingOverview(signal?: AbortSignal): Promise<ManufacturingOverview> {
  const body = await loadData('/yuanshu-hangyu-data/manufacturing/overview', '制造概览', signal)
  if (typeof body !== 'object' || body === null || !('counts' in body)
    || !('orders' in body) || !Array.isArray(body.orders)
    || !('events' in body) || !Array.isArray(body.events)) {
    throw new Error('制造数据接口返回结构不完整。')
  }
  return body as ManufacturingOverview
}

/** 查询订单到工单、工序的追溯详情，只接受准确的订单业务编号。 */
export async function loadManufacturingOrderDetail(code: string, signal?: AbortSignal): Promise<ManufacturingOrderDetail> {
  if (!/^[A-Za-z0-9_-]{1,120}$/u.test(code)) throw new Error('订单编号格式不正确。')
  const body = await loadData(`/yuanshu-hangyu-data/manufacturing/orders/${encodeURIComponent(code)}`, '订单详情', signal)
  if (typeof body !== 'object' || body === null || !('order' in body) || typeof body.order !== 'object'
    || body.order === null || !('work_orders' in body) || !Array.isArray(body.work_orders)) {
    throw new Error('订单详情接口返回结构不完整。')
  }
  return body as ManufacturingOrderDetail
}

/** 服务端查询当前数据集订单，关键词和分页参数在数据库中执行。 */
export async function loadManufacturingOrderPage(query: {
  readonly page: number
  readonly pageSize: number
  readonly keyword: string
  readonly status: string
  readonly sortBy: string
  readonly sortDir: 'asc' | 'desc'
}, signal?: AbortSignal): Promise<ManufacturingOrderPage> {
  const params = new URLSearchParams({ page: String(query.page), page_size: String(query.pageSize),
    sort_by: query.sortBy, sort_dir: query.sortDir })
  if (query.keyword.trim()) params.set('q', query.keyword.trim())
  if (query.status) params.set('status', query.status)
  const body = await loadData(`/yuanshu-hangyu-data/manufacturing/orders?${params}`, '订单列表', signal)
  if (typeof body !== 'object' || body === null || !('items' in body) || !Array.isArray(body.items)
    || !('total' in body) || typeof body.total !== 'number') throw new Error('订单列表接口返回结构不完整。')
  return body as ManufacturingOrderPage
}
