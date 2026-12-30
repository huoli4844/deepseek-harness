/** 财务单据台账投影：把合同、发票与付款申请整理为可检索、可查看关联证据的对象。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceQueueEvidence, FinanceQueueTone } from './finance-queue-model.ts'
import type { FinanceLedger, FinanceLedgerItem } from './finance-ledger-model.ts'
import { contractEvidence, currencyOf, dateKey, fieldsOf, invoiceEvidence, linkedContract, linkedRequest,
  money, paymentTarget, requestCode, requestEvidence, rowNumber, text } from './finance-queue-helpers.ts'
import type { FinanceBoard } from './model.ts'
import { financeLabel } from './presentation.ts'

const LINKED_NONE: readonly FinanceQueueEvidence[] = [
  { key: 'no-links', title: '关联单据', description: '当前可见数据中未匹配到关联记录' },
]

function statusTone(status: string | undefined): FinanceQueueTone {
  if (status === undefined) return 'neutral'
  if (['pending', 'unpaid', 'rejected', 'terminated', 'void'].includes(status)) return 'warn'
  if (['approved', 'active'].includes(status)) return 'accent'
  if (['paid', 'completed', 'closed'].includes(status)) return 'ok'
  return 'neutral'
}

function contractIdOf(row: BusinessRecord): string | undefined {
  return text(row.contract_id)
}

function contractItem(row: BusinessRecord, board: FinanceBoard): FinanceLedgerItem {
  const id = text(row.id) ?? '?'
  const code = text(row.code ?? row.contract_no ?? row.name) ?? `#${id}`
  const status = text(row.status)
  const type = text(row.contract_type)
  const dictionaries = board.dictionaries
  const statusLabel = status === undefined ? '状态待核实' : financeLabel(status, dictionaries?.shaoshi_canonical_status)
  const typeLabel = type === undefined ? undefined : financeLabel(type, dictionaries?.ss_init_admin_11_main_contract_type)
  const invoices = board.invoices.filter(invoice => contractIdOf(invoice) === id)
  const requests = board.requests.filter(request => contractIdOf(request) === id)
  const evidence = [...invoices.slice(0, 4).map(invoice => invoiceEvidence(invoice, dictionaries)),
    ...requests.slice(0, 4).map(request => requestEvidence(request, dictionaries))]
  const amount = rowNumber(row, 'total_amount') ?? rowNumber(row, 'amount')
  return {
    id: `contract:${id}`, kind: 'contract', title: `合同 ${code}`,
    status: statusLabel, statusTone: statusTone(status),
    ...(amount === undefined ? {} : { amount: money(amount, currencyOf(row)), amountLabel: '合同金额' }),
    summary: [typeLabel, dateKey(row.sign_date) === undefined ? undefined : `签订 ${dateKey(row.sign_date)}`]
      .filter((item): item is string => item !== undefined).join(' · ') || '合同基本信息来自当前财务数据',
    meta: `合同编号 ${code} · 关联发票 ${invoices.length} 张 · 付款申请 ${requests.length} 笔`,
    fields: fieldsOf([
      ['合同编号', code],
      ['合同名称', text(row.name ?? row.title)],
      ['合同类型', typeLabel],
      ['合同状态', status === undefined ? undefined : statusLabel],
      ['签订日期', dateKey(row.sign_date)],
      ['合同金额', money(amount, currencyOf(row))],
      ['创建时间', dateKey(row.created_at)],
      ['项目', text(row.project_name ?? row.project_code)],
    ]),
    evidence: evidence.length > 0 ? evidence : LINKED_NONE,
    assistantContext: `当前对象：合同 ${code}（${status === undefined ? '状态待核实' : statusLabel}）；合同金额 ${money(amount, currencyOf(row)) ?? '待核实'}；关联发票 ${invoices.length} 张；关联付款申请 ${requests.length} 笔。`,
    assistantPrompts: ['这份合同的发票和付款申请有哪些？', '生成合同核对摘要'],
  }
}

function invoiceItem(row: BusinessRecord, board: FinanceBoard): FinanceLedgerItem {
  const id = text(row.id) ?? '?'
  const code = text(row.invoice_no ?? row.code) ?? `#${id}`
  const status = text(row.payment_status)
  const dictionaries = board.dictionaries
  const statusLabel = status === undefined ? '状态待核实' : financeLabel(status, dictionaries?.shaoshi_payment_status_2)
  const typeLabel = text(row.invoice_type) === undefined ? undefined
    : financeLabel(text(row.invoice_type) ?? '', dictionaries?.ss_invoice_type)
  const currency = currencyOf(row)
  const invoiceAmount = rowNumber(row, 'invoice_amount') ?? rowNumber(row, 'total_amount')
  const remaining = rowNumber(row, 'remaining_amount')
  const contract = linkedContract(board, row)
  const request = linkedRequest(board, row)
  const evidence: FinanceQueueEvidence[] = [
    ...(contract === undefined ? [] : [contractEvidence(contract, dictionaries)]),
    ...(request === undefined ? [] : [requestEvidence(request, dictionaries)]),
  ]
  const amountValue = remaining !== undefined && remaining > 0 ? remaining : invoiceAmount
  const projectName = text(row.project_name ?? row.project_code)
  return {
    id: `invoice:${id}`, kind: 'invoice', title: `发票 ${code}`,
    status: statusLabel, statusTone: statusTone(status),
    ...(amountValue === undefined ? {} : { amount: money(amountValue, currency) }),
    amountLabel: remaining !== undefined && remaining > 0 ? '剩余未付' : '发票金额',
    summary: [dateKey(row.invoice_date ?? row.created_at) === undefined ? undefined : `开票 ${dateKey(row.invoice_date ?? row.created_at)}`,
      projectName].filter((item): item is string => item !== undefined).join(' · ') || '发票信息来自当前财务数据',
    meta: `发票号 ${code} · 关联合同 ${contract === undefined ? '未匹配' : text(contract.code ?? contract.contract_no ?? contract.id) ?? '已匹配'}`
      + ` · 关联付款申请 ${request === undefined ? '未匹配' : requestCode(request)}`,
    fields: fieldsOf([
      ['发票号码', code],
      ['发票金额', money(invoiceAmount, currency)],
      ['已付金额', money(rowNumber(row, 'paid_amount'), currency)],
      ['剩余未付', money(remaining, currency)],
      ['付款状态', status === undefined ? undefined : statusLabel],
      ['发票类型', typeLabel],
      ['开票日期', dateKey(row.invoice_date ?? row.created_at)],
      ['项目', projectName],
    ]),
    evidence: evidence.length > 0 ? evidence : LINKED_NONE,
    assistantContext: `当前对象：发票 ${code}（${status === undefined ? '状态待核实' : statusLabel}）；发票金额 ${money(invoiceAmount, currency) ?? '待核实'}；`
      + `剩余未付 ${money(remaining, currency) ?? '待核实'}；关联合同 ${contract === undefined ? '未匹配' : text(contract.code ?? contract.contract_no ?? contract.id) ?? '已匹配'}；关联付款申请 ${request === undefined ? '未匹配' : requestCode(request)}。`,
    assistantPrompts: ['这张发票关联了哪些合同和付款申请？', '核对发票金额与未付余额'],
    invoice: row,
  }
}

function requestItem(row: BusinessRecord, board: FinanceBoard): FinanceLedgerItem {
  const id = text(row.id) ?? '?'
  const code = requestCode(row)
  const status = text(row.status)
  const dictionaries = board.dictionaries
  const statusLabel = status === undefined ? '状态待核实' : financeLabel(status, dictionaries?.ss_payment_request_status)
  const currency = currencyOf(row)
  const apply = rowNumber(row, 'apply_amount')
  const paid = rowNumber(row, 'paid_amount')
  const remaining = apply !== undefined && paid !== undefined && apply >= paid ? apply - paid : undefined
  const contract = linkedContract(board, row)
  const invoices = board.invoices.filter(invoice => text(invoice.payment_request_id) === id
    || (text(row.invoice_no) !== undefined && text(invoice.invoice_no) === text(row.invoice_no)))
  const evidence: FinanceQueueEvidence[] = [
    ...(contract === undefined ? [] : [contractEvidence(contract, dictionaries)]),
    ...invoices.slice(0, 4).map(invoice => invoiceEvidence(invoice, dictionaries)),
  ]
  const type = text(row.payment_type)
  const typeLabel = type === undefined ? undefined : financeLabel(type, dictionaries?.ss_payment_type)
  return {
    id: `request:${id}`, kind: 'request', title: `付款申请 ${code}`,
    status: statusLabel, statusTone: statusTone(status),
    ...(apply === undefined ? {} : { amount: money(apply, currency) }), amountLabel: '申请金额',
    summary: [typeLabel, dateKey(row.payment_date) === undefined ? undefined : `计划付款 ${dateKey(row.payment_date)}`]
      .filter((item): item is string => item !== undefined).join(' · ') || '付款申请信息来自当前财务数据',
    meta: `申请单号 ${code} · 申请人 ${text(row.applicant_user_id) === undefined ? '未登记' : `#${text(row.applicant_user_id)}`}`
      + ` · 关联合同 ${contract === undefined ? '未匹配' : text(contract.code ?? contract.contract_no ?? contract.id) ?? '已匹配'}`,
    fields: fieldsOf([
      ['申请单号', code],
      ['付款类型', typeLabel],
      ['申请金额', money(apply, currency)],
      ['已付金额', money(paid, currency)],
      ['剩余应付', money(remaining, currency)],
      ['状态', status === undefined ? undefined : statusLabel],
      ['币种', currency],
      ['计划付款日期', dateKey(row.payment_date)],
      ['创建时间', dateKey(row.created_at)],
      ['申请人', text(row.applicant_user_id) === undefined ? undefined : `账号 #${text(row.applicant_user_id)}`],
      ['审批人', text(row.approver_user_id) === undefined ? undefined : `账号 #${text(row.approver_user_id)}`],
      ['备注', text(row.remark)],
    ]),
    evidence: evidence.length > 0 ? evidence : LINKED_NONE,
    assistantContext: `当前对象：付款申请 ${code}（${status === undefined ? '状态待核实' : statusLabel}）；申请金额 ${money(apply, currency) ?? '待核实'}；`
      + `已付 ${money(paid, currency) ?? '待核实'}；关联合同 ${contract === undefined ? '未匹配' : text(contract.code ?? contract.contract_no ?? contract.id) ?? '已匹配'}；关联发票 ${invoices.length} 张。`,
    assistantPrompts: ['这笔付款申请关联哪些合同和发票？', '核对应付与已付金额'],
    payment: paymentTarget(row),
  }
}

/** 从财务看板快照生成单据台账对象与类别计数。 */
export function financeLedger(board: FinanceBoard): FinanceLedger {
  const items: FinanceLedgerItem[] = [
    ...board.contracts.map(row => contractItem(row, board)),
    ...board.invoices.map(row => invoiceItem(row, board)),
    ...board.requests.map(row => requestItem(row, board)),
  ]
  return {
    items,
    counts: {
      all: items.length,
      contract: items.filter(item => item.kind === 'contract').length,
      invoice: items.filter(item => item.kind === 'invoice').length,
      request: items.filter(item => item.kind === 'request').length,
    },
  }
}

/** 将台账对象上下文与用户问题合并为助手提示。 */
export function financeLedgerPrompt(item: FinanceLedgerItem, question: string): string {
  return `请基于以下财务单据对象回答问题或生成核对摘要。\n${item.assistantContext}\n\n问题：${question}`
}
