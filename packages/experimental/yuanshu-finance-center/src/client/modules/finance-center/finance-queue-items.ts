/** 将付款申请、发票、项目预算成本与工资批次投影为财务工作台工作项。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ManagementPeriod } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { periodContains } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { verifiedSalary } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceQueueEvidence, FinanceQueueStep, FinanceWorkItem } from './finance-queue-model.ts'
import { contractEvidence, currencyOf, dateKey, fieldsOf, groupForDate, invoiceEvidence, linkedContract, linkedRequest,
  money, PAYROLL_STATUS, paymentTarget, requestCode, requestEvidence, rowNumber, stepsDone, text } from './finance-queue-helpers.ts'
import type { FinanceBoard, FinanceProject, FinanceSnapshot } from './model.ts'
import { financeLabel } from './presentation.ts'

function formatSummary(parts: readonly (string | undefined)[]): string {
  return parts.filter((item): item is string => item !== undefined && item !== '').join(' · ')
}

function linkedInvoices(board: FinanceBoard, row: BusinessRecord): readonly BusinessRecord[] {
  const id = text(row.id)
  const invoiceNo = text(row.invoice_no)
  return board.invoices.filter(invoice => (id !== undefined && text(invoice.payment_request_id) === id)
    || (invoiceNo !== undefined && text(invoice.invoice_no) === invoiceNo))
}

function paymentEvidence(board: FinanceBoard, row: BusinessRecord): readonly FinanceQueueEvidence[] {
  const contract = linkedContract(board, row)
  const invoices = linkedInvoices(board, row)
  const dictionaries = board.dictionaries
  const evidence: FinanceQueueEvidence[] = []
  if (contract !== undefined) evidence.push(contractEvidence(contract, dictionaries))
  if (invoices.length > 0) {
    for (const invoice of invoices.slice(0, 3)) evidence.push(invoiceEvidence(invoice, dictionaries))
  } else if (text(row.invoice_no) !== undefined) {
    evidence.push({ key: 'invoice-reference', title: `发票 ${text(row.invoice_no) ?? ''}`,
      ...(rowNumber(row, 'invoice_amount') === undefined ? {} : { meta: `发票金额 ${money(rowNumber(row, 'invoice_amount'), currencyOf(row))}` }),
      description: '来自当前付款申请记录；当前可见发票中未匹配到对应记录' })
  } else {
    evidence.push({ key: 'invoice-reference', title: '关联发票', description: '当前可见发票中未匹配到关联发票' })
  }
  evidence.push(requestEvidence(row, dictionaries))
  return evidence
}

/** 生成待审批或已审批待付款申请工作项。 */
export function paymentItem(row: BusinessRecord, board: FinanceBoard, kind: 'payment-pending' | 'payment-approved',
  today: string, month: string): FinanceWorkItem {
  const id = text(row.id) ?? '?'
  const code = requestCode(row)
  const pending = kind === 'payment-pending'
  const status = text(row.status)
  const statusLabel = pending ? '待审批' : '已审批待付款'
  const currency = currencyOf(row)
  const apply = rowNumber(row, 'apply_amount')
  const paid = rowNumber(row, 'paid_amount')
  const remaining = !pending && apply !== undefined && paid !== undefined && apply >= paid ? apply - paid : undefined
  const amountValue = pending ? apply : remaining ?? apply
  const amountLabel = pending ? '申请金额' : remaining !== undefined ? '剩余应付' : '申请金额'
  const due = dateKey(row.payment_date) ?? (pending ? dateKey(row.created_at) : undefined)
  const contract = linkedContract(board, row)
  const invoices = linkedInvoices(board, row)
  const type = text(row.payment_type)
  const tags = [
    ...(type === undefined ? [] : [financeLabel(type, board.dictionaries?.ss_payment_type)]),
    ...(currency !== undefined && currency !== 'CNY' ? [currency] : []),
  ]
  const summary = pending
    ? `等待审批${due === undefined ? '' : ` · 计划付款 ${due}`}`
    : `计划付款 ${dateKey(row.payment_date) ?? '待核实'} · 剩余应付 ${money(remaining, currency) ?? '待核实'}`
  const meta = `申请人 ${text(row.applicant_user_id) === undefined ? '未登记' : `#${text(row.applicant_user_id)}`}`
    + ` · 创建 ${dateKey(row.created_at) ?? '时间待核实'}`
    + (pending ? '' : ` · 审批人 ${text(row.approver_user_id) === undefined ? '未登记' : `#${text(row.approver_user_id)}`}`)
  const steps: readonly FinanceQueueStep[] = stepsDone(['合同', '发票', '付款申请', '审批', '付款'], pending ? '审批' : '付款')
  return {
    id: `${kind}:${id}`, kind, filter: 'payments', group: groupForDate(due, today), title: `付款申请 ${code}`,
    status: statusLabel, statusTone: pending ? 'warn' : 'accent',
    ...(amountValue === undefined ? {} : { amount: money(amountValue, currency) }),
    amountLabel, summary, meta, tags,
    ...(due === undefined ? {} : { dueDate: due }),
    fields: fieldsOf([
      ['付款类型', type === undefined ? undefined : financeLabel(type, board.dictionaries?.ss_payment_type)],
      ['币种', currency],
      ['申请金额', money(apply, currency)],
      ['已付金额', money(paid, currency)],
      ['剩余应付', money(remaining, currency)],
      ['付款日期', dateKey(row.payment_date)],
      ['创建时间', dateKey(row.created_at)],
      ['申请人', text(row.applicant_user_id) === undefined ? undefined : `账号 #${text(row.applicant_user_id)}`],
      ['审批人', text(row.approver_user_id) === undefined ? undefined : `账号 #${text(row.approver_user_id)}`],
      ['付款阶段', text(row.payment_stage)],
      ['备注', text(row.remark)],
    ]),
    steps, evidence: paymentEvidence(board, row), nextStep: pending
      ? '先核对合同、发票与申请金额是否一致，确认审批责任人后再处理审批；审批金额不等于待付余额。'
      : '核实付款计划与已付金额；记录付款回执前确认金额、日期、银行流水与分配明细。',
    assistantContext: `当前对象：付款申请 ${code}（${statusLabel}，申请金额 ${money(apply, currency) ?? '待核实'}，已付金额 ${money(paid, currency) ?? '待核实'}）；`
      + `关联合同 ${contract === undefined ? '未匹配' : text(contract.code ?? contract.contract_no ?? contract.id) ?? '已匹配'}；`
      + `关联发票 ${invoices.length > 0 ? invoices.map(invoice => text(invoice.invoice_no ?? invoice.code ?? invoice.id)).filter(Boolean).join('、') : '未匹配'}；`
      + `期间 ${month}${status === undefined ? '' : `；原始状态 ${status}`}。`,
    assistantPrompts: pending
      ? ['核对合同、发票与申请金额', '生成本次审批核对摘要']
      : ['这笔付款的剩余应付和付款计划是什么？', '核对付款回执与已付记录'],
    detailId: 'requests', detailLabel: '查看付款申请明细',
    payment: paymentTarget(row),
  }
}

/** 生成未付款发票工作项。 */
export function invoiceItem(row: BusinessRecord, board: FinanceBoard, today: string, month: string): FinanceWorkItem {
  const id = text(row.id) ?? '?'
  const code = text(row.invoice_no ?? row.code) ?? `#${id}`
  const status = text(row.payment_status)
  const statusLabel = status === undefined ? '状态待核实' : financeLabel(status, board.dictionaries?.shaoshi_payment_status_2)
  const currency = currencyOf(row)
  const invoiceAmount = rowNumber(row, 'invoice_amount') ?? rowNumber(row, 'total_amount')
  const remaining = rowNumber(row, 'remaining_amount')
  const amountValue = remaining !== undefined && remaining > 0 ? remaining : invoiceAmount
  const request = linkedRequest(board, row)
  const due = request === undefined ? undefined : dateKey(request.payment_date)
  const contract = linkedContract(board, row)
  const dictionaries = board.dictionaries
  const evidence: FinanceQueueEvidence[] = []
  if (contract !== undefined) evidence.push(contractEvidence(contract, dictionaries))
  if (request !== undefined) evidence.push(requestEvidence(request, dictionaries))
  evidence.push({
    key: 'invoice-facts', title: `发票 ${code}`,
    ...(invoiceAmount === undefined ? {} : { meta: `发票金额 ${money(invoiceAmount, currency)}` }),
    description: formatSummary([dateKey(row.invoice_date ?? row.created_at) === undefined ? undefined
      : `开票 ${dateKey(row.invoice_date ?? row.created_at)}`,
    text(row.invoice_type) === undefined ? undefined
      : financeLabel(text(row.invoice_type) ?? '', dictionaries?.ss_invoice_type),
    text(row.project_name ?? row.project_code)]) || '发票状态与金额来自当前财务数据',
  })
  const projectName = text(row.project_name ?? row.project_code)
  return {
    id: `invoice-unpaid:${id}`, kind: 'invoice-unpaid', filter: 'invoices', group: groupForDate(due, today),
    title: `发票 ${code}`, status: statusLabel, statusTone: status === 'unpaid' ? 'warn' : 'neutral',
    ...(amountValue === undefined ? {} : { amount: money(amountValue, currency) }),
    amountLabel: remaining !== undefined && remaining > 0 ? '剩余未付' : '发票金额',
    summary: `开票 ${dateKey(row.invoice_date ?? row.created_at) ?? '日期待核实'}${projectName === undefined ? '' : ` · ${projectName}`}`,
    meta: `发票 ${code} · 关联付款申请 ${request === undefined ? '未匹配' : requestCode(request)}`,
    tags: [status === undefined ? '状态待核实' : statusLabel, ...(currency !== undefined && currency !== 'CNY' ? [currency] : [])],
    ...(due === undefined ? {} : { dueDate: due }),
    fields: fieldsOf([
      ['发票金额', money(invoiceAmount, currency)],
      ['已付金额', money(rowNumber(row, 'paid_amount'), currency)],
      ['剩余未付', money(remaining, currency)],
      ['开票日期', dateKey(row.invoice_date ?? row.created_at)],
      ['发票类型', text(row.invoice_type) === undefined ? undefined
        : financeLabel(text(row.invoice_type) ?? '', dictionaries?.ss_invoice_type)],
      ['项目', projectName],
      ['关联合同', contract === undefined ? undefined : `合同 ${text(contract.code ?? contract.contract_no ?? contract.id) ?? '已匹配'}`],
      ['关联付款申请', request === undefined ? undefined : `付款申请 ${requestCode(request)}`],
    ]),
    steps: stepsDone(['合同', '发票', '付款申请', '审批', '付款'], request === undefined ? '发票' : '审批'),
    evidence,
    nextStep: '核对发票与合同、付款申请的关联、金额和付款状态；未关联付款申请时先确认由哪笔申请付款，再安排付款。',
    assistantContext: `当前对象：发票 ${code}（${statusLabel}，发票金额 ${money(invoiceAmount, currency) ?? '待核实'}，剩余未付 ${money(remaining, currency) ?? '待核实'}）；`
      + `关联合同 ${contract === undefined ? '未匹配' : text(contract.code ?? contract.contract_no ?? contract.id) ?? '已匹配'}；`
      + `关联付款申请 ${request === undefined ? '未匹配' : requestCode(request)}；期间 ${month}。`,
    assistantPrompts: ['这张发票为什么未付款？', '核对发票与合同、付款申请的关联'],
    detailId: 'invoices', detailLabel: '查看发票明细',
  }
}

/** 从项目预算与成本记录生成详情证据。 */
export function projectEvidence(row: FinanceProject): readonly FinanceQueueEvidence[] {
  const budget = row.budget?.amount
  const cost = row.cost?.amount
  const evidence: FinanceQueueEvidence[] = []
  if (budget != null && budget > 0n && cost != null) {
    const variance = cost - budget
    const utilization = budget > 0n ? `${(Number(cost * 10000n / budget) / 100).toFixed(1)}%` : undefined
    evidence.push({
      key: 'project-budget', title: '预算与成本',
      ...(utilization === undefined ? {} : { meta: `执行率 ${utilization}` }),
      description: `预算 ${money(budget)} · 累计成本 ${money(cost)} · ${variance > 0n ? '超预算' : '差额'} ${money(variance > 0n ? variance : -variance)}`,
    })
  } else {
    evidence.push({
      key: 'project-missing', title: '预算或成本缺失',
      description: `预算金额${budget == null ? '缺失' : budget <= 0n ? '尚未设置' : '已提供'}，累计成本${cost == null ? '缺失' : '已提供'}；不按零预算判断超支`,
    })
  }
  const categories = row.budget?.categories
  if (categories !== undefined && categories.size > 0) {
    const items = [...categories.entries()].sort((left, right) => left[1] === right[1] ? 0 : left[1] < right[1] ? 1 : -1).slice(0, 4)
    evidence.push({ key: 'project-categories', title: '预算分类',
      description: items.map(([name, amount]) => `${name || '未分类'} ${money(amount)}`).join(' · ') })
  }
  if (row.cost?.costs !== undefined && row.cost.costs.length > 0) {
    const totals = new Map<string, bigint>()
    for (const item of row.cost.costs) {
      const key = item.category || '未分类'
      totals.set(key, (totals.get(key) ?? 0n) + item.amount)
    }
    const top = [...totals.entries()].sort((left, right) => left[1] === right[1] ? 0 : left[1] < right[1] ? 1 : -1).slice(0, 4)
    evidence.push({ key: 'project-costs', title: '成本构成',
      description: top.map(([name, amount]) => `${name} ${money(amount)}`).join(' · ') })
  }
  return evidence
}

/** 生成项目成本超预算或预算/成本缺失工作项。 */
export function projectItem(row: FinanceProject, over: boolean): FinanceWorkItem {
  const budget = row.budget?.amount
  const cost = row.cost?.amount
  const known = over || (budget != null && budget > 0n && cost != null)
  const variance = over && budget != null && cost != null ? cost - budget : undefined
  const utilization = known && budget != null && cost != null && budget > 0n
    ? `${(Number(cost * 10000n / budget) / 100).toFixed(1)}%` : undefined
  const code = row.code || '未登记编码'
  const name = row.name || code
  return {
    id: `${over ? 'project-over' : 'project-incomplete'}:${code}`,
    kind: over ? 'project-over' : 'project-incomplete', filter: 'projects', group: 'follow-up',
    title: `项目 ${name}`,
    status: over ? '成本超预算' : '预算或成本缺失', statusTone: over ? 'warn' : 'neutral',
    ...(over && variance !== undefined ? { amount: money(variance), amountLabel: '超预算' } : {}),
    summary: known ? `负责人 ${row.managerName || '未登记'} · 执行率 ${utilization ?? '待核实'}` : '预算尚未设置或缺少累计成本，不参与超预算判断',
    meta: `项目编码 ${code}${row.startDate || row.endDate ? ` · ${row.startDate || '—'} ~ ${row.endDate || '—'}` : ''}`,
    tags: over ? ['成本超预算'] : ['预算或成本缺失'],
    fields: fieldsOf([
      ['项目编码', code],
      ['负责人', row.managerName || undefined],
      ['预算', money(budget ?? undefined)],
      ['累计成本', money(cost ?? undefined)],
      ['差额', money(variance === undefined ? undefined : variance > 0n ? variance : -variance)],
      ['执行率', utilization],
      ['项目周期', row.startDate || row.endDate ? `${row.startDate || '—'} ~ ${row.endDate || '—'}` : undefined],
    ]),
    steps: [], evidence: projectEvidence(row),
    nextStep: over ? '复核超支科目与原因，确认剩余完工投入；预算结余不等于利润。' : '补齐项目预算或累计成本后再判断超支风险，不用缺失值代替零。',
    assistantContext: `当前对象：项目 ${name}（${code}，${over ? '成本超预算' : '预算或成本缺失'}）；负责人 ${row.managerName || '未登记'}；`
      + `预算 ${money(budget ?? undefined) ?? '待核实'}，累计成本 ${money(cost ?? undefined) ?? '待核实'}，执行率 ${utilization ?? '待核实'}。`,
    assistantPrompts: over ? ['为什么这个项目超预算？', '生成项目成本复核摘要'] : ['这个项目缺少哪些预算或成本信息？'],
    detailId: 'projectComparison', detailLabel: '查看项目预算与成本明细', tab: 'budget',
  }
}

/** 生成当前期间工资批次待复核工作项；工资复核动作未开放时只提供查看与助手上下文。 */
export function payrollItems(snapshot: FinanceSnapshot | undefined, month: string, mode: ManagementPeriod): readonly FinanceWorkItem[] {
  const runsRead = snapshot?.expenditure?.runs, payrollRead = snapshot?.expenditure?.payroll
  if (runsRead?.state !== 'ready' || payrollRead?.state !== 'ready') return []
  const rows = runsRead.rows.filter(row => periodContains(row.period, month, mode) && text(row.run_type) === 'MONTHLY'
    && ['DRAFT', 'CALCULATING', 'PENDING_CONFIRM'].includes(text(row.status) ?? ''))
  return rows.map((run): FinanceWorkItem => {
    const id = text(run.id) ?? '?'
    const code = text(run.run_no) ?? `#${id}`
    const items = payrollRead.rows.filter(item => text(item.run_id) === id)
    const people = items.length === 0 ? undefined : new Set(items.map(item => text(item.employee_id)).filter(Boolean)).size
    const draft = items.filter(item => text(item.status) === 'DRAFT').length
    const grossCents = verifiedSalary(items)
    const gross = grossCents === undefined ? undefined : grossCents / 100
    const status = text(run.status)
    const statusLabel = status === undefined ? '状态待核实' : PAYROLL_STATUS[status] ?? status
    return {
      id: `payroll-pending:${id}`, kind: 'payroll-pending', filter: 'payroll', group: 'follow-up',
      title: `工资批次 ${code}`, status: statusLabel, statusTone: 'warn',
      ...(gross === undefined ? {} : { amount: money(gross), amountLabel: '应发参考' }),
      summary: `${text(run.period) ?? month} 月度工资 · ${people === undefined ? '人数待核实' : `${people} 人`} · ${draft} 条草稿明细待复核`,
      meta: `批次 ${code} · 期间 ${text(run.period) ?? month}`,
      tags: ['月度工资', statusLabel],
      fields: fieldsOf([
        ['批次号', code],
        ['期间', text(run.period)],
        ['批次类型', text(run.run_type)],
        ['状态', statusLabel],
        ['覆盖人数', people === undefined ? undefined : `${people} 人`],
        ['草稿明细', items.length === 0 ? undefined : `${draft} 条`],
        ['应发参考', money(gross)],
      ]),
      steps: [], evidence: [
        { key: 'payroll-run', title: '工资批次', description: `${text(run.period) ?? month} 月度工资 · ${statusLabel}` },
        { key: 'payroll-items', title: '明细汇总', description: `共 ${items.length} 条明细，其中草稿 ${draft} 条；应发工资仅为核算参考，不等于实发` },
      ],
      nextStep: '先复核草稿明细与差异；应发工资仅为核算参考，不等于实发金额或企业全成本。',
      assistantContext: `当前对象：工资批次 ${code}（${text(run.period) ?? month}，${statusLabel}）；覆盖人数 ${people ?? '待核实'}；`
        + `明细 ${items.length} 条，其中草稿 ${draft} 条；应发参考 ${money(gross) ?? '待核实'}。`,
      assistantPrompts: ['这批工资还有哪些草稿未复核？', '汇总本月工资批次异常'],
    }
  })
}
