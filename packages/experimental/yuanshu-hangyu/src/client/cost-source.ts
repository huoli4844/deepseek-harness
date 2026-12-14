/** 成本经营页唯一的数据入口：从 DSH 宿主代理读取本机 Python API。 */
import type { CostOverview } from './cost-model.ts'
import { loadData } from './data-response.ts'

/** 获取双厂经营概览，失败时向容器抛出可展示错误。 */
export async function loadCostOverview(signal?: AbortSignal): Promise<CostOverview> {
  const body = await loadData('/yuanshu-hangyu-data/cost/overview', '经营概览', signal)
  if (typeof body !== 'object' || body === null || !('orders' in body) || !Array.isArray(body.orders)
    || !('plants' in body) || !Array.isArray(body.plants)) {
    throw new Error('航宇数据接口返回结构不完整。')
  }
  return body as CostOverview
}
