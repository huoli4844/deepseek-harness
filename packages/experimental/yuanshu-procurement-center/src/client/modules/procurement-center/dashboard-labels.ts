/** 采购图表文案映射：正式枚举只翻译显示，未知值不猜含义。 */

import type { ProcurementT } from './model.ts'

/** 指标标识到界面文案键，模型输出无任意文案执行能力。 */
export const DASHBOARD_TITLES: Readonly<Record<string, string>> = {
  netAmount: 'purchaseBoard.netAmount', toBeConverted: 'purchaseBoard.toBeConverted',
  monthlyAmount: 'purchaseBoard.monthlyAmount', monthlyCount: 'purchaseBoard.monthlyCount', orderStatus: 'purchaseBoard.orderStatus',
  approval: 'purchaseBoard.approval', conversion: 'purchaseBoard.conversion', supplierTop: 'purchaseBoard.supplierTop',
  delivery: 'purchaseBoard.delivery', materialTop: 'purchaseBoard.materialTop', urgency: 'purchaseBoard.urgency',
  approvalAging: 'purchaseBoard.approvalAging', draftAging: 'purchaseBoard.draftAging', dueSoon: 'purchaseBoard.dueSoon',
  overdueRisk: 'purchaseBoard.overdueRisk', pendingSupplier: 'purchaseBoard.pendingSupplier', expiring: 'purchaseBoard.expiring',
  unawarded: 'purchaseBoard.unawarded',
}
const ENUMS: Readonly<Record<string, string>> = {
  draft: 'purchaseBoard.draft', pending: 'purchaseBoard.pending', approved: 'purchaseBoard.approved',
  confirmed: 'purchaseBoard.confirmed', shipping: 'purchaseBoard.shipping', partial: 'purchaseBoard.partial',
  completed: 'purchaseBoard.completed', cancelled: 'purchaseBoard.cancelled', rejected: 'purchaseBoard.rejected',
  urgent: 'purchaseBoard.urgent', high: 'purchaseBoard.high', normal: 'purchaseBoard.normal', low: 'purchaseBoard.low',
  requisitions: 'purchaseBoard.requisitions', compared: 'purchaseBoard.compared', ordered: 'purchaseBoard.ordered', arrived: 'purchaseBoard.arrived',
  onTime: 'purchaseBoard.onTime', late: 'purchaseBoard.late', unknown: 'purchaseBoard.unknown',
}
/** 仅固定枚举图表使用翻译，供应商名和物料名保留原文避免名称误翻译。 */
export function dashboardLabel(value: string, metric: string, t: ProcurementT): string {
  if (metric === 'orderStatus' && value === 'partial') return t('purchaseBoard.partialDelivery')
  return ['orderStatus', 'approval', 'urgency', 'conversion', 'delivery'].includes(metric)
    ? t(ENUMS[value] ?? 'purchaseBoard.unknown') : value
}

/** 单据详情中的状态展示中文，不扩展数据库枚举。 */
export function procurementStatus(value: unknown, t: ProcurementT): string {
  return typeof value === 'string' ? t(ENUMS[value] ?? 'purchaseBoard.unknown') : t('purchaseBoard.unknown')
}
