/** 采购待办我的工作数据源：只读取个人待办所需的订单、请购与供应商，不加载订单明细与字典。 */
import { createAccessRead, type PersonalAccess } from '../../shared/personal-identity.ts'
import type { ProcurementDashboardData } from './dashboard-model.ts'
import { completeProcurementRows, procurementResult } from './dashboard-source.ts'
import { scopedProcurementRead } from './source.ts'

/** 我的工作采购待办快照：综合数据与当前员工权限分别降级。 */
export interface ProcurementMyWorkSnapshot {
  readonly data: ProcurementDashboardData
  readonly access: PersonalAccess
}

/**
 * 创建我的工作采购待办数据源；可注入身份读取器用于离线验证。
 * @param access - 读取当前员工身份与权限的函数。
 * @returns 读取采购个人待办快照的函数。
 */
export function createProcurementMyWorkSource(
  access = createAccessRead(undefined, 'procurement access'),
): (signal: AbortSignal) => Promise<ProcurementMyWorkSnapshot> {
  return async (signal: AbortSignal): Promise<ProcurementMyWorkSnapshot> => {
    const scoped = scopedProcurementRead()
    const [orders, requisitions, suppliers, accessState] = await Promise.all([
      procurementResult(() => completeProcurementRows('purchase-orders', signal, scoped)),
      procurementResult(() => completeProcurementRows('requisitions', signal, scoped)),
      procurementResult(() => completeProcurementRows('suppliers', signal, scoped)),
      access(signal),
    ])
    signal.throwIfAborted()
    return { data: { orders, requisitions, suppliers }, access: accessState }
  }
}
