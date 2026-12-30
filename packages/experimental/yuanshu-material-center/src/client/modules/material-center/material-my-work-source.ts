/**
 * 物资待办「我的工作」数据源：只读取个人待办相关的到货记录与盘点单，
 * 不加载物料档案、分类与库存集合，减少摘要加载的请求数量。
 */
import {
  BusinessReadError,
  completeBusinessRows,
  queryBusinessResource,
  scopedBusinessRead,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialRead, MaterialSnapshot } from './model.ts'

const MINE_RESOURCES = ['arrivals', 'stock-checks'] as const

/** 物资待办贡献数据源读取函数。 */
export type MaterialMyWorkSource = (signal: AbortSignal) => Promise<MaterialSnapshot>

/**
 * 创建物资待办轻量数据源；可注入业务读取函数用于离线验证。
 * @param read - 业务资源读取实现。
 * @returns 返回仅含到货与盘点相关资源及空占位的物资快照。
 */
export function createMaterialMyWorkSource(
  read: typeof queryBusinessResource = queryBusinessResource,
): MaterialMyWorkSource {
  return async (signal: AbortSignal): Promise<MaterialSnapshot> => {
    const scoped = scopedBusinessRead(read)
    const load = async (resource: string): Promise<MaterialRead> => {
      try {
        return { state: 'ready', rows: await completeBusinessRows(resource, signal, scoped) }
      } catch (error) {
        signal.throwIfAborted()
        return { state: error instanceof BusinessReadError && [401, 403].includes(error.status) ? 'denied' : 'failure' }
      }
    }
    const [arrivals, stockChecks] = await Promise.all([
      load(MINE_RESOURCES[0]),
      load(MINE_RESOURCES[1]),
    ])
    signal.throwIfAborted()
    return {
      materials: { state: 'ready', rows: [] },
      'material-categories': { state: 'ready', rows: [] },
      inventory: { state: 'ready', rows: [] },
      arrivals,
      'stock-checks': stockChecks,
    }
  }
}
