/** 财务队列投影的格式化、日期与关联证据辅助函数，不访问网络或界面。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinancePaymentTarget, FinanceQueueEvidence, FinanceQueueField, FinanceQueueGroupKey, FinanceQueueStep } from './finance-queue-model.ts'
import type { FinanceBoard, FinanceDictionaries, FinanceProject, FinanceState } from './model.ts'
import { financeLabel, financeMoney } from './presentation.ts'

/** 队列时间分组标签。 */
export const GROUP_LABELS: Readonly<Record<FinanceQueueGroupKey, string>> = {
  overdue: '逾期', today: '今日', week: '本周', 'follow-up': '待跟进',
}
/** 队列分组的固定展示顺序。 */
export const GROUP_ORDER: readonly FinanceQueueGroupKey[] = ['overdue', 'today', 'week', 'follow-up']
/** 财务数据源状态中文标签。 */
export const STATE_TEXT: Readonly<Record<FinanceState, string>> = {
  loading: '正在加载', ready: '已就绪', denied: '权限受限', failure: '读取失败',
  missing: '数据不完整', unsupported: '暂未提供',
}
/** 工资批次状态中文标签。 */
export const PAYROLL_STATUS: Readonly<Record<string, string>> = {
  DRAFT: '草稿', CALCULATING: '计算中', PENDING_CONFIRM: '待确认', CONFIRMED: '已确认', PAID: '已发放', CLOSED: '已归档',
}

/**
 * 判断项目预算的完成状态；预算未设置或成本缺失都归为不完整，避免零预算被误判为预算正常。
 * @param row - 项目预算与成本记录。
 * @returns `over` 超预算、`incomplete` 预算或成本未齐备、`healthy` 预算正常。
 */
export function projectBudgetState(row: FinanceProject): 'over' | 'incomplete' | 'healthy' {
  const budget = row.budget?.amount
  const cost = row.cost?.amount
  if (budget == null || budget <= 0n || cost == null) return 'incomplete'
  return cost > budget ? 'over' : 'healthy'
}

/** 将未知值转为非空文本或数字字符串。 */
export function text(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() === '' ? undefined : value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return undefined
}

/** 将未知值转为非负数字，不接受布尔或空字符串。 */
export function number(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : undefined
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined
  }
  return undefined
}

/** 读取业务记录中的非负数字字段。 */
export function rowNumber(row: BusinessRecord, key: string): number | undefined {
  return number(row[key])
}

/** 读取可作为写路径标识的正整数记录编号。 */
export function positiveRecordId(value: unknown): number | undefined {
  const parsed = number(value)
  return parsed !== undefined && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined
}

/**
 * 从付款申请记录提取写操作目标，仅保留原始字段可核实的编号、状态与金额。
 * @param row - 付款申请业务记录。
 * @returns 写操作判定所需的付款申请目标。
 */
export function paymentTarget(row: BusinessRecord): FinancePaymentTarget {
  const recordId = positiveRecordId(row.id)
  const code = text(row.code ?? row.payment_no)
  const status = text(row.status)
  const applyAmount = rowNumber(row, 'apply_amount')
  const paidAmount = rowNumber(row, 'paid_amount')
  return {
    ...(recordId === undefined ? {} : { recordId }),
    ...(code === undefined ? {} : { code }),
    ...(status === undefined ? {} : { status }),
    ...(applyAmount === undefined ? {} : { applyAmount }),
    ...(paidAmount === undefined ? {} : { paidAmount }),
  }
}

/** 仅读取人民币记录中的非负数字字段，混币种返回未定义。 */
export function cnyNumber(row: BusinessRecord, key: string): number | undefined {
  const currency = text(row.currency)
  if (currency !== undefined && currency !== 'CNY') return undefined
  return rowNumber(row, key)
}

/** 读取业务记录币种编码。 */
export function currencyOf(row: BusinessRecord): string | undefined {
  return text(row.currency)
}

/** 格式化人民币或带币种金额；未提供金额返回未定义。 */
export function money(value: number | bigint | undefined, currency?: string): string | undefined {
  if (value === undefined) return undefined
  const shown = `¥${financeMoney(value)}`
  return currency !== undefined && currency !== 'CNY' ? `${currency} ${financeMoney(value)}` : shown
}

/** 将日期或带时区时间转换为上海时区日期键。 */
export function dateKey(value: unknown): string | undefined {
  const raw = text(value)
  if (raw === undefined) return undefined
  const dateOnly = /^(\d{4}-\d{2}-\d{2})$/u.exec(raw)
  if (dateOnly?.[1] !== undefined) return dateOnly[1]
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return undefined
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(new Date(parsed))
}

/** 按日期相对今天的结果划分队列时间分组。 */
export function groupForDate(date: string | undefined, today: string): FinanceQueueGroupKey {
  if (date === undefined) return 'follow-up'
  if (date < today) return 'overdue'
  if (date === today) return 'today'
  const delta = Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)
  return Number.isFinite(delta) && delta <= 7 * 86_400_000 ? 'week' : 'follow-up'
}

/** 去除空值后生成详情字段列表。 */
export function fieldsOf(entries: readonly (readonly [string, string | undefined])[]): readonly FinanceQueueField[] {
  return entries.flatMap(([label, value]) => value === undefined || value === '' ? [] : [{ label, value }])
}

/** 根据当前节点生成单据链步骤状态。 */
export function stepsDone(labels: readonly string[], current: string): readonly FinanceQueueStep[] {
  const currentIndex = labels.indexOf(current)
  return labels.map((label, index) => ({ label, state: index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'pending' }))
}

/** 取出付款申请单号并回落到标识。 */
export function requestCode(row: BusinessRecord): string {
  return text(row.code) ?? text(row.payment_no) ?? `#${text(row.id) ?? '?'}`
}

/** 从合同记录生成工作项证据。 */
export function contractEvidence(contract: BusinessRecord, dictionaries?: FinanceDictionaries): FinanceQueueEvidence {
  const code = text(contract.code ?? contract.contract_no ?? contract.name) ?? `#${text(contract.id) ?? '?'}`
  const status = text(contract.status)
  const amount = number(contract.total_amount ?? contract.amount)
  const meta = [status === undefined ? undefined
    : financeLabel(status, dictionaries?.shaoshi_canonical_status), amount === undefined ? undefined : `合同金额 ${money(amount)}`]
    .filter((item): item is string => item !== undefined).join(' · ') || undefined
  const description = [
    dateKey(contract.sign_date) === undefined ? undefined : `签订 ${dateKey(contract.sign_date)}`,
    text(contract.contract_type) === undefined ? undefined
      : financeLabel(text(contract.contract_type) ?? '', dictionaries?.ss_init_admin_11_main_contract_type),
  ].filter((item): item is string => item !== undefined).join(' · ') || '当前工作项关联的合同'
  return { key: `contract-${code}`, title: `合同 ${code}`, ...(meta === undefined ? {} : { meta }), description }
}

/** 从发票记录生成工作项证据。 */
export function invoiceEvidence(invoice: BusinessRecord, dictionaries?: FinanceDictionaries): FinanceQueueEvidence {
  const code = text(invoice.invoice_no ?? invoice.code) ?? `#${text(invoice.id) ?? '?'}`
  const status = text(invoice.payment_status)
  const amount = rowNumber(invoice, 'invoice_amount') ?? rowNumber(invoice, 'total_amount')
  const remaining = rowNumber(invoice, 'remaining_amount')
  const meta = [
    status === undefined ? undefined : financeLabel(status, dictionaries?.shaoshi_payment_status_2),
    amount === undefined ? undefined : `发票金额 ${money(amount, currencyOf(invoice))}`,
    remaining !== undefined && remaining > 0 ? `剩余 ${money(remaining, currencyOf(invoice))}` : undefined,
  ].filter((item): item is string => item !== undefined).join(' · ') || undefined
  const description = [dateKey(invoice.invoice_date ?? invoice.created_at) === undefined ? undefined
    : `开票 ${dateKey(invoice.invoice_date ?? invoice.created_at)}`, text(invoice.project_name ?? invoice.project_code)]
    .filter((item): item is string => item !== undefined).join(' · ') || '当前工作项关联的发票'
  return { key: `invoice-${code}`, title: `发票 ${code}`, ...(meta === undefined ? {} : { meta }), description }
}

/** 从付款申请记录生成工作项证据。 */
export function requestEvidence(row: BusinessRecord, dictionaries?: FinanceDictionaries): FinanceQueueEvidence {
  const code = requestCode(row)
  const status = text(row.status)
  const amount = rowNumber(row, 'apply_amount')
  const paid = rowNumber(row, 'paid_amount')
  const meta = [status === undefined ? undefined
    : financeLabel(status, dictionaries?.ss_payment_request_status),
  amount === undefined ? undefined : `申请 ${money(amount, currencyOf(row))}`,
  paid === undefined ? undefined : `已付 ${money(paid, currencyOf(row))}`]
    .filter((item): item is string => item !== undefined).join(' · ') || undefined
  return { key: `request-${code}`, title: `付款申请 ${code}`, ...(meta === undefined ? {} : { meta }),
    description: [dateKey(row.payment_date) === undefined ? undefined : `计划付款 ${dateKey(row.payment_date)}`,
      text(row.payment_type) === undefined ? undefined
        : financeLabel(text(row.payment_type) ?? '', dictionaries?.ss_payment_type)]
      .filter((item): item is string => item !== undefined).join(' · ') || '当前工作项关联的付款申请' }
}

/** 按合同标识在当前可见合同中查找关联合同。 */
export function linkedContract(board: FinanceBoard, row: BusinessRecord): BusinessRecord | undefined {
  const id = text(row.contract_id)
  return id === undefined ? undefined : board.contracts.find(contract => text(contract.id) === id)
}

/** 按付款申请标识在当前可见申请中查找关联申请。 */
export function linkedRequest(board: FinanceBoard, row: BusinessRecord): BusinessRecord | undefined {
  const id = text(row.payment_request_id)
  return id === undefined ? undefined : board.requests.find(request => text(request.id) === id)
}

/** 仅对全部为人民币且字段可解析的记录求金额合计。 */
export function sumCny(rows: readonly BusinessRecord[], fields: readonly string[]): number | undefined {
  const values = rows.map((row) => {
    for (const field of fields) {
      const value = cnyNumber(row, field)
      if (value !== undefined) return value
    }
    return undefined
  })
  return values.every((value): value is number => value !== undefined) ? values.reduce((sum, value) => sum + value, 0) : undefined
}

/** 汇总已审批申请的人民币剩余应付，任一行口径不完整时返回未定义。 */
export function sumApprovedPending(rows: readonly BusinessRecord[]): number | undefined {
  const values = rows.map((row) => {
    const apply = cnyNumber(row, 'apply_amount'), paid = cnyNumber(row, 'paid_amount')
    return apply !== undefined && paid !== undefined && apply >= paid ? apply - paid : undefined
  })
  return values.every((value): value is number => value !== undefined) ? values.reduce((sum, value) => sum + value, 0) : undefined
}
