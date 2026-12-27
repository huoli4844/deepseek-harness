/** 财务中心展示投影：格式化金额和明细，不更改后台原值。 */
import type { ArchiveRow, ArchiveSort } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceProject } from './model.ts'

export function financeMoney(value: bigint | number | undefined): string {
  if (value === undefined) return '— — —'
  const yuan = typeof value === 'bigint' ? Number(value) / 100 : value
  return Number.isFinite(yuan) ? yuan.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '— — —'
}

/** 财务单据状态、合同类型与付款类型的已核实中文含义；未知编码原样保留。 */
const financeLabels: Readonly<Record<string, string>> = {
  active: '执行中', draft: '草稿', completed: '已完成', closed: '已关闭', terminated: '已终止', void: '已作废',
  pending: '待审批', approved: '已审批', paid: '已付款', rejected: '已驳回', unpaid: '未付款',
  purchase: '采购', sales: '销售', service: '服务', engineering: '工程', outsourcing: '外包',
  lease: '租赁', other: '其他', unspecified: '未填写',
}

/**
 * 把后台枚举编码转为中文展示；未登记编码保持原值。
 * @param key - 后台返回的状态或类型原始编码。
 * @returns 中文含义或原始编码。
 */
export function financeLabel(key: string): string {
  return financeLabels[key] ?? key
}
function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '— — —'
}
function cellText(value: ArchiveRow['cells'][string]): string {
  return typeof value === 'object' ? value.text : String(value ?? '')
}
function sortRows(rows: ArchiveRow[], sort: ArchiveSort): ArchiveRow[] {
  return rows.sort((a, b) => cellText(a.cells[sort.key]).localeCompare(cellText(b.cells[sort.key]), 'zh-CN',
    { numeric: true }) * (sort.direction === 'asc' ? 1 : -1))
}
/** 下钻时保留项目预算与成本的独立汇总金额。 */
export function projectDetailRows(rows: readonly FinanceProject[], sort: ArchiveSort): readonly ArchiveRow[] {
  return sortRows(rows.map(row => ({ key: row.code, cells: { code: row.code, name: row.name,
    budget: financeMoney(row.budget?.amount ?? undefined), cost: financeMoney(row.cost?.amount ?? undefined),
    manager: row.managerName || '— — —' } })), sort)
}
/** 发票和申请保留自身单据类型，申请金额不标为实付。 */
export function documentDetailRows(rows: readonly BusinessRecord[], kind: 'invoice' | 'request' | 'contract',
  sort: ArchiveSort): readonly ArchiveRow[] {
  return sortRows(rows.map((row, index) => ({ key: text(row.id ?? index), cells: {
    code: text(kind === 'invoice' ? row.invoice_no ?? row.code ?? row.id : row.code ?? row.id),
    name: text(row.title ?? row.name ?? row.remark ?? row.description),
    status: text(kind === 'invoice' ? row.payment_status : row.status), category: text(row.contract_type),
    amount: text(kind === 'invoice' ? row.invoice_amount : kind === 'contract' ? row.total_amount : row.apply_amount),
    created: text(kind === 'invoice' ? row.invoice_date ?? row.created_at : row.created_at),
  } })), sort)
}
