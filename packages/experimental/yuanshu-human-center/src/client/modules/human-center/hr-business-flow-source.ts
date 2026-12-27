/** 人力业务图谱只读数据源：通过工作台组织代理读取流程目录与节点数量，不访问写入接口。 */
import type { FlowCatalog, FlowEdge, FlowGroup, FlowNode } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 人力业务图谱：流程目录与按节点统计的业务记录数量。 */
export interface HrBusinessFlow {
  readonly catalog: FlowCatalog
  readonly nodeTotals: Readonly<Record<string, number>>
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function read(path: string, signal: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (token === null || tenant === null) throw new Error('请先登录元枢工作台')
  const response = await fetch(path, { signal, cache: 'no-store',
    headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant } })
  if (!response.ok) throw new Error(response.status === 403 ? '当前账号没有人力业务图谱的读取权限'
    : response.status === 404 ? '后台尚未发布人力业务图谱'
      : `人力业务图谱读取失败（HTTP ${response.status}）`)
  const envelope: unknown = await response.json()
  if (!object(envelope) || envelope.code !== 200 || !object(envelope.data)) {
    throw new Error(object(envelope) && typeof envelope.message === 'string' ? envelope.message : '人力业务图谱响应格式无效')
  }
  return envelope.data
}

function extractOptionalString(value: Record<string, unknown>, key: string): { readonly [name: string]: string } {
  const item = value[key]
  return typeof item === 'string' ? { [key]: item } : {}
}

function parseNode(value: unknown): FlowNode | undefined {
  if (!object(value) || typeof value.key !== 'string' || typeof value.label !== 'string') return undefined
  const tables = Array.isArray(value.tables) ? value.tables.filter((item): item is string => typeof item === 'string') : undefined
  return {
    key: value.key, label: value.label,
    ...extractOptionalString(value, 'caption'), ...extractOptionalString(value, 'description'),
    ...extractOptionalString(value, 'icon'),
    ...(tables === undefined ? {} : { tables }),
  }
}

function parseEdge(value: unknown): FlowEdge | undefined {
  if (!object(value) || typeof value.key !== 'string'
    || typeof value.source !== 'string' || typeof value.target !== 'string') return undefined
  return {
    key: value.key, source: value.source, target: value.target,
    ...extractOptionalString(value, 'label'), ...extractOptionalString(value, 'condition'),
    ...extractOptionalString(value, 'requirement'),
    ...(typeof value.affectsLayout === 'boolean' ? { affectsLayout: value.affectsLayout } : {}),
  }
}

function parseGroup(value: unknown): FlowGroup | undefined {
  if (!object(value) || typeof value.key !== 'string' || !Array.isArray(value.nodes) || !Array.isArray(value.edges)) return undefined
  const nodes = value.nodes.filter((item): item is string => typeof item === 'string')
  const edges = value.edges.map(parseEdge).filter((item): item is FlowEdge => item !== undefined)
  return { key: value.key, ...extractOptionalString(value, 'label'), nodes, edges }
}

function parseCatalog(data: unknown): FlowCatalog {
  const raw = object(data) && object(data.catalog) ? data.catalog : undefined
  if (raw === undefined || typeof raw.key !== 'string' || typeof raw.title !== 'string'
    || !Array.isArray(raw.nodes) || !Array.isArray(raw.groups)) throw new Error('人力业务流程目录格式无效')
  const nodes = raw.nodes.map(parseNode).filter((item): item is FlowNode => item !== undefined)
  const groups = raw.groups.map(parseGroup).filter((item): item is FlowGroup => item !== undefined)
  if (nodes.length === 0 || groups.length === 0) throw new Error('人力业务流程目录没有可用节点')
  return {
    key: raw.key, title: raw.title,
    ...extractOptionalString(raw, 'subtitle'),
    ...(typeof raw.revision === 'number' ? { revision: raw.revision } : {}),
    nodes, groups,
  }
}

function parseCounts(data: unknown): Readonly<Record<string, number>> {
  if (!object(data) || !object(data.nodeTotals)) return {}
  const totals: Record<string, number> = {}
  for (const [key, value] of Object.entries(data.nodeTotals)) {
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) totals[key] = value
  }
  return totals
}

/**
 * 并行读取人力业务流程目录与节点记录数；节点数量读取失败时保留图谱但不显示数量。
 * @param signal - 组件卸载时取消请求。
 * @returns 已验证的流程目录与节点数量。
 */
export async function fetchHrBusinessFlow(signal: AbortSignal): Promise<HrBusinessFlow> {
  const catalogPromise = read('/yuanshu-workbench/organization/hr-business-flow', signal)
  const countsPromise = read('/yuanshu-workbench/organization/hr-business-flow-counts', signal)
    .catch(() => undefined)
  const [catalogData, countsData] = await Promise.all([catalogPromise, countsPromise])
  return { catalog: parseCatalog(catalogData), nodeTotals: parseCounts(countsData) }
}
