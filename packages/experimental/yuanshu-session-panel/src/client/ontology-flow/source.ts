/** 本体流程数据层：从宿主持有路由读取插件内置流程文件并校验结构；不访问业务数据库。 */
import type { OntologyFlow, OntologyFlowEdge, OntologyFlowNode } from './model.ts'

const ROUTE = '/yuanshu-hangyu/ontology-flows'

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('workbench-client-token')
  return token === null || token === '' ? {} : { authorization: `Bearer ${token}` }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined
}

function numeric(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function identifier(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

function parseNode(value: unknown): OntologyFlowNode | undefined {
  if (!isRecord(value)) return undefined
  const id = identifier(value.id)
  const name = text(value.name)
  const x = numeric(value.x)
  const y = numeric(value.y)
  if (id === undefined || name === undefined || x === undefined || y === undefined) return undefined
  const total = numeric(value.total)
  const subtitle = text(value.subtitle) ?? (total === undefined ? undefined : `共 ${total} 条`)
  const caption = text(value.caption)
  const description = text(value.description)
  const apiName = text(value.apiName)
  const path = text(value.path)
  return {
    id, name, x, y,
    tables: Array.isArray(value.tables)
      ? value.tables.map(text).filter((item): item is string => item !== undefined) : [],
    ...(caption === undefined ? {} : { caption }),
    ...(description === undefined ? {} : { description }),
    ...(subtitle === undefined ? {} : { subtitle }),
    ...(apiName === undefined ? {} : { apiName }),
    ...(path === undefined ? {} : { path }),
  }
}

function parseEdge(value: unknown, ids: ReadonlySet<string>, byApi: ReadonlyMap<string, string>): OntologyFlowEdge | undefined {
  if (!isRecord(value)) return undefined
  const rawSource = identifier(value.source) ?? identifier(value.sourceKey)
  const rawTarget = identifier(value.target) ?? identifier(value.targetKey)
  const source = rawSource === undefined ? undefined : ids.has(rawSource) ? rawSource : byApi.get(rawSource)
  const target = rawTarget === undefined ? undefined : ids.has(rawTarget) ? rawTarget : byApi.get(rawTarget)
  if (source === undefined || target === undefined) return undefined
  return { source, target, label: text(value.displayName) ?? text(value.apiName) ?? '' }
}

/**
 * 解析宿主返回的本体流程响应；跳过结构不完整的流程或关系。
 * @param payload - 宿主路由返回的 JSON 数据。
 * @returns 通过结构校验的本体流程列表。
 */
export function parseOntologyFlows(payload: unknown): readonly OntologyFlow[] {
  if (!isRecord(payload) || !Array.isArray(payload.flows)) throw new Error('本体流程响应格式无效')
  const flows: OntologyFlow[] = []
  for (const raw of payload.flows) {
    if (!isRecord(raw) || !Array.isArray(raw.nodes)) continue
    const title = text(raw.title)
    if (title === undefined) continue
    const nodes = raw.nodes.map(parseNode).filter((node): node is OntologyFlowNode => node !== undefined)
    const ids = new Set(nodes.map(node => node.id))
    if (nodes.length === 0 || ids.size !== nodes.length) continue
    const byApi = new Map(nodes.flatMap(node => node.apiName === undefined ? [] : [[node.apiName, node.id] as const]))
    const edges = (Array.isArray(raw.relations) ? raw.relations : [])
      .map(edge => parseEdge(edge, ids, byApi))
      .filter((edge): edge is OntologyFlowEdge => edge !== undefined)
    const focusKey = identifier(raw.focusKey)
    flows.push({ title, ...(focusKey === undefined ? {} : { focusKey }), nodes, edges })
  }
  return flows
}

/**
 * 读取宿主内置的本体流程文件。
 * @param signal - 请求取消信号。
 * @returns 已校验的本体流程列表。
 */
export async function loadOntologyFlows(signal?: AbortSignal): Promise<readonly OntologyFlow[]> {
  const response = await fetch(ROUTE, { signal: signal ?? null, cache: 'no-store', headers: authHeaders() })
  if (!response.ok) {
    throw new Error(response.status === 401 || response.status === 403
      ? '请先登录后查看本体流程' : `本体流程加载失败（HTTP ${response.status}）`)
  }
  return parseOntologyFlows(await response.json())
}
