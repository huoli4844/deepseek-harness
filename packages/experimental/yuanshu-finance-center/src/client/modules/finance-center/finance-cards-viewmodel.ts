/** 财务明细卡片投影：把合同、发票、付款申请与项目预算转为摘要卡片，不访问网络。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceBoard, FinanceDetailId, FinanceDictionaries } from './model.ts'
import { financeLabel, financeMoney } from './presentation.ts'
import { projectBudgetState } from './finance-queue-helpers.ts'

/** 卡片内的一项字段。 */
export interface FinanceCardField {
  readonly label: string
  readonly value: string
}

/** 一张财务单据统计卡片。 */
export interface FinanceDetailCard {
  readonly key: string | number
  readonly heading: string
  readonly statusLabel: string | undefined
  readonly fields: readonly FinanceCardField[]
}

function text(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() === '' ? undefined : value
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : undefined
  return undefined
}

function money(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  if (typeof value === 'string' && value.trim() === '') return undefined
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : undefined
}

function date(value: unknown): string | undefined {
  const raw = text(value)
  if (raw === undefined) return undefined
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/u.test(raw) ? raw.slice(0, 16).replace('T', ' ') : raw.slice(0, 10)
}

function field(label: string, value: string | undefined): readonly FinanceCardField[] {
  return value === undefined ? [] : [{ label, value }]
}

function recordField(row: BusinessRecord, labels: readonly (readonly [string, string])[]): readonly FinanceCardField[] {
  return labels.flatMap(([name, label]) => field(label, text(row[name])))
}

function projectCards(board: FinanceBoard): readonly FinanceDetailCard[] {
  return board.projects.map((row) => {
    const budget = row.budget?.amount
    const cost = row.cost?.amount
    const filter = projectBudgetState(row)
    const known = filter !== 'incomplete'
    const variance = known && budget != null && cost != null ? cost - budget : undefined
    const utilization = known && budget != null && cost != null && budget > 0n
      ? `${(Number(cost * 10000n / budget) / 100).toFixed(1)}%` : undefined
    const status = !known ? '数据待补齐' : filter === 'over' ? '成本已超预算' : '未超预算'
    return {
      key: row.code,
      heading: row.name,
      statusLabel: status,
      fields: [
        ...field('项目编码', row.code),
        ...field('负责人', row.managerName || undefined),
        ...field('预算（元）', budget == null ? undefined : financeMoney(budget)),
        ...field('成本（元）', cost == null ? undefined : financeMoney(cost)),
        ...field('差额（元）', variance === undefined ? undefined : financeMoney(variance)),
        ...field('预算执行率', utilization),
      ],
    }
  })
}

function contractCards(rows: readonly BusinessRecord[], dictionaries?: FinanceDictionaries): readonly FinanceDetailCard[] {
  return rows.map((row, index) => {
    const key = text(row.id) ?? index
    const heading = text(row.name) ?? text(row.title) ?? text(row.contract_no) ?? text(row.code) ?? `合同 #${String(key)}`
    const status = text(row.status)
    const type = text(row.contract_type)
    return {
      key, heading, statusLabel: status === undefined ? undefined : financeLabel(status, dictionaries?.shaoshi_canonical_status),
      fields: [
        ...field('合同编号', text(row.code ?? row.contract_no)),
        ...field('合同类型', type === undefined ? undefined : financeLabel(type, dictionaries?.ss_init_admin_11_main_contract_type)),
        ...recordField(row, [['sign_date', '签订日期']]),
        ...field('合同金额（元）', money(row.total_amount ?? row.amount)),
        ...field('创建时间', date(row.created_at)),
      ],
    }
  })
}

function invoiceCards(rows: readonly BusinessRecord[], dictionaries?: FinanceDictionaries): readonly FinanceDetailCard[] {
  return rows.map((row, index) => {
    const key = text(row.id) ?? index
    const heading = text(row.invoice_no) ?? text(row.code) ?? text(row.title) ?? `发票 #${String(key)}`
    const status = text(row.payment_status)
    const type = text(row.invoice_type)
    return {
      key, heading, statusLabel: status === undefined ? undefined : financeLabel(status, dictionaries?.shaoshi_payment_status_2),
      fields: [
        ...field('发票金额（元）', money(row.invoice_amount ?? row.amount)),
        ...field('开票日期', date(row.invoice_date ?? row.created_at)),
        ...field('发票类型', type === undefined ? undefined : financeLabel(type, dictionaries?.ss_invoice_type)),
        ...field('项目', text(row.project_name ?? row.project_code)),
      ],
    }
  })
}

function requestCards(rows: readonly BusinessRecord[], dictionaries?: FinanceDictionaries): readonly FinanceDetailCard[] {
  return rows.map((row, index) => {
    const key = text(row.id) ?? index
    const heading = text(row.code) ?? text(row.payment_no) ?? text(row.title) ?? `付款申请 #${String(key)}`
    const status = text(row.status)
    const type = text(row.payment_type)
    return {
      key, heading, statusLabel: status === undefined ? undefined : financeLabel(status, dictionaries?.ss_payment_request_status),
      fields: [
        ...field('申请金额（元）', money(row.apply_amount)),
        ...field('已付金额（元）', money(row.paid_amount)),
        ...field('付款类型', type === undefined ? undefined : financeLabel(type, dictionaries?.ss_payment_type)),
        ...field('币种', text(row.currency)),
        ...field('付款日期', date(row.payment_date ?? row.paid_at)),
        ...field('创建时间', date(row.created_at)),
      ],
    }
  })
}

function isProjectDetail(detail: FinanceDetailId): boolean {
  return detail === 'budget' || detail === 'cost' || detail === 'projectComparison'
}

function isContractDetail(detail: FinanceDetailId): boolean {
  return detail === 'contractAmount' || detail === 'contracts' || detail === 'contractTrend'
    || detail === 'contractStatuses' || detail === 'contractTypes'
}

function isInvoiceDetail(detail: FinanceDetailId): boolean {
  return detail === 'invoices' || detail === 'invoiceTrend' || detail === 'invoiceStatuses'
}

/**
 * 按统计卡片或图表标识选择对应业务记录并生成摘要卡片。
 * @param board - 财务统计看板。
 * @param detail - 被点击的指标或图表标识。
 * @returns 对应单据的卡片列表；无记录时为空。
 */
export function financeDetailCards(board: FinanceBoard, detail: FinanceDetailId): readonly FinanceDetailCard[] {
  if (isProjectDetail(detail)) return projectCards(board)
  if (isContractDetail(detail)) return contractCards(board.contracts, board.dictionaries)
  if (isInvoiceDetail(detail)) return invoiceCards(board.invoices, board.dictionaries)
  return requestCards(board.requests, board.dictionaries)
}
