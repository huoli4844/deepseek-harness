/** 物资写操作入口：为到货收货与盘点完成构造字段、二次确认动作和请求体，不发起请求。 */
import { compactWriteBody, type BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { accessAllows, type PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialListItem } from './material-workspace.ts'
import { arrivalNeedsReceipt, stockCheckOpen } from './material-workspace.ts'
import { materialText } from './selectors.ts'

/** 到货收货与盘点完成所需的后台权限编码。 */
export const MATERIAL_WRITE_PERMISSIONS = {
  receiveArrival: 'shaoshi.business.procurement.deliveries:update',
  completeStockCheck: 'shaoshi.business.quality.stock-checks:update',
} as const

function numericId(value: unknown): string | undefined {
  const text = materialText(value)
  return /^[1-9]\d*$/u.test(text) ? text : undefined
}

/**
 * 判断到货单当前是否可提交收货。
 * @param item - 到货台账条目。
 * @returns 标识有效且尚未记录收货时返回 true。
 */
export function canReceiveArrival(item: MaterialListItem): boolean {
  return numericId(item.record.id) !== undefined && arrivalNeedsReceipt(item.record)
}

/**
 * 判断盘点单当前是否可提交完成。
 * @param item - 盘点台账条目。
 * @returns 标识有效且盘点尚未结束时返回 true。
 */
export function canCompleteStockCheck(item: MaterialListItem): boolean {
  return numericId(item.record.id) !== undefined && stockCheckOpen(item.record)
}

/**
 * 构造到货收货动作。
 * @param item - 当前选中的到货记录。
 * @returns 可交给通用写弹窗执行的动作描述。
 */
export function receiveArrivalAction(item: MaterialListItem): BusinessWriteAction {
  const id = numericId(item.record.id) ?? ''
  return {
    id: `arrival-receive:${id}`,
    title: `确认收货 · ${item.title}`,
    description: '确认到货单的实际收货数量、仓库与库位；提交后由后台更新到货与库存记录。',
    submitLabel: '确认收货',
    successText: '到货收货已提交，正在重新读取物资数据。',
    note: '只提交请求体中已填写的字段；到货单已记录收货后不再重复提供入口。',
    permission: MATERIAL_WRITE_PERMISSIONS.receiveArrival,
    path: `/api/v1/apps/shaoshi/arrivals/${id}/receive`,
    method: 'POST',
    fields: [
      { name: 'received_qty', label: '收货数量', type: 'number', required: true, min: 0, step: 'any' },
      { name: 'warehouse', label: '仓库', type: 'text' },
      { name: 'location', label: '库位', type: 'text' },
      { name: 'received_at', label: '收货时间（带时区 ISO 时间）', type: 'text', placeholder: '例如 2026-01-01T09:00:00+08:00' },
    ],
    buildBody: values => compactWriteBody(values, ['received_qty']),
  }
}

/**
 * 构造盘点完成动作。
 * @param item - 当前选中的盘点单。
 * @returns 可交给通用写弹窗执行的动作描述。
 */
export function completeStockCheckAction(item: MaterialListItem): BusinessWriteAction {
  const id = numericId(item.record.id) ?? ''
  return {
    id: `stock-check-complete:${id}`,
    title: `完成盘点 · ${item.title}`,
    description: '提交盘点实际日期、是否仅记录结果与备注；盘点差异明细尚未纳管，完成后由后台校验库存结果。',
    submitLabel: '确认完成盘点',
    successText: '盘点完成结果已提交，正在重新读取物资数据。',
    note: '字段来自后台盘点完成接口契约；盘点差异行需要后台提供盘点明细只读接口后再补充编辑。',
    permission: MATERIAL_WRITE_PERMISSIONS.completeStockCheck,
    path: `/api/v1/apps/shaoshi/stock-checks/${id}/complete`,
    method: 'POST',
    fields: [
      { name: 'actual_date', label: '实际盘点日期', type: 'date' },
      { name: 'record_only', label: '仅记录盘点结果', type: 'checkbox' },
      { name: 'remark', label: '备注', type: 'textarea' },
    ],
    buildBody: values => compactWriteBody(values),
  }
}

/**
 * 根据台账条目的业务类型、状态与当前账号权限决定可用写操作与提示。
 * @param item - 到货或盘点台账条目。
 * @param access - 当前员工身份与权限。
 * @param kind - 对象类型，用于区分到货收货与盘点完成。
 * @returns 可用动作或不可用原因。
 */
export function materialActionView(item: MaterialListItem, access: PersonalAccess | undefined,
  kind: 'arrival' | 'stock-check'): {
  readonly action?: BusinessWriteAction
  readonly hint?: string
} {
  if (kind === 'arrival') {
    if (!canReceiveArrival(item)) return { hint: '该到货单已记录收货或状态不允许重复收货。' }
    if (!accessAllows(access, MATERIAL_WRITE_PERMISSIONS.receiveArrival)) return { hint: '当前账号未授予到货收货操作权限。' }
    return { action: receiveArrivalAction(item) }
  }
  if (!canCompleteStockCheck(item)) return { hint: '该盘点单已完成或已关闭。' }
  if (!accessAllows(access, MATERIAL_WRITE_PERMISSIONS.completeStockCheck)) return { hint: '当前账号未授予盘点完成操作权限。' }
  return { action: completeStockCheckAction(item) }
}
