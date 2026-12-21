/** 图谱数据只经工作台同源只读代理获取；不依赖 React 或图表引擎。 */
import { sameRefreshedAccess } from '../access-identity.ts'
import type { FlowCatalog, FlowSummary } from './model.ts'

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function read(path: string, signal: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new Error('请先登录元枢工作台')
  const response = await fetch(`/yuanshu-workbench/business-flows${path}`, {
    signal, cache: 'no-store', headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
  })
  if (!sameRefreshedAccess(token, localStorage.getItem('workbench-client-token'))
    || tenant !== localStorage.getItem('yuanshu-active-tenant')) throw new Error('登录身份已切换，请重新加载')
  if (!response.ok) throw new Error(response.status === 403 ? '当前账号没有流程图谱读取权限'
    : response.status === 404 ? '后台尚未发布流程图谱接口' : `流程图谱读取失败（HTTP ${response.status}）`)
  const envelope: unknown = await response.json()
  if (!object(envelope) || envelope.code !== 200 || !object(envelope.data)) {
    throw new Error(object(envelope) && typeof envelope.message === 'string' ? envelope.message : '流程图谱响应格式无效')
  }
  return envelope.data
}

/** 获取当前账号可见的流程列表。 */
export async function listFlows(signal: AbortSignal): Promise<readonly FlowSummary[]> {
  const data = await read('', signal)
  if (!object(data) || !Array.isArray(data.items)) throw new Error('流程列表格式无效')
  return data.items.filter((item): item is FlowSummary => object(item)
    && typeof item.key === 'string' && typeof item.title === 'string')
}

/** 获取流程节点的业务记录数量；数量接口失败由调用方决定是否降级。 */
export async function getFlowCounts(key: string, signal: AbortSignal): Promise<Readonly<Record<string, number>>> {
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/u.test(key)) throw new Error('流程标识无效')
  const data = await read(`/${encodeURIComponent(key)}/counts`, signal)
  if (!object(data) || !object(data.nodeTotals)) throw new Error('流程节点数量格式无效')
  const totals: Record<string, number> = {}
  for (const [nodeKey, value] of Object.entries(data.nodeTotals)) {
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) totals[nodeKey] = value
  }
  return totals
}

/** 获取流程完整的节点和发布关系；不裁剪节点与连线。 */
export async function getFlow(key: string, signal: AbortSignal): Promise<FlowCatalog> {
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/u.test(key)) throw new Error('流程标识无效')
  const data = await read(`/${encodeURIComponent(key)}`, signal)
  const catalog = object(data) ? data.catalog : undefined
  if (!object(catalog) || typeof catalog.key !== 'string' || typeof catalog.title !== 'string'
    || !Array.isArray(catalog.nodes) || !Array.isArray(catalog.groups)) throw new Error('图谱结构无效')
  if (!catalog.nodes.every((node: unknown) => object(node) && typeof node.key === 'string'
    && typeof node.label === 'string') || !catalog.groups.every((group: unknown) => object(group)
      && typeof group.key === 'string' && Array.isArray(group.nodes) && Array.isArray(group.edges)
      && group.nodes.every((node: unknown) => typeof node === 'string')
      && group.edges.every((edge: unknown) => object(edge) && typeof edge.key === 'string'
        && typeof edge.source === 'string' && typeof edge.target === 'string'))) throw new Error('图谱节点或关系格式无效')
  return catalog as unknown as FlowCatalog
}
