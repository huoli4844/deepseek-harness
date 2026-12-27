/** 工资批次投影：复用 source 已读取的 payroll-runs 与 payroll-items，只暴露安全字段与汇总参考。 */
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { verifiedSalary } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ExpenditureEvidence } from './expenditure-model.ts'
import type { FinanceQueueTone } from './finance-queue-model.ts'
import { fieldsOf, money, PAYROLL_STATUS, STATE_TEXT, text } from './finance-queue-helpers.ts'
import type { FinancePayrollBoard, FinancePayrollItem } from './finance-payroll-model.ts'
import type { FinanceRead, FinanceState } from './model.ts'

const STATUS_TONES: Readonly<Record<string, FinanceQueueTone>> = {
  DRAFT: 'warn', CALCULATING: 'warn', PENDING_CONFIRM: 'warn', CONFIRMED: 'accent', PAID: 'ok', CLOSED: 'ok',
}

function readStateLabel(read: FinanceRead<BusinessRecord> | undefined): string {
  return STATE_TEXT[read?.state ?? 'loading']
}

function payrollItem(run: BusinessRecord, payrollRead: FinanceRead<BusinessRecord> | undefined): FinancePayrollItem {
  const id = text(run.id) ?? '?'
  const code = text(run.run_no) ?? `#${id}`
  const period = text(run.period)
  const runType = text(run.run_type)
  const status = text(run.status)
  const statusLabel = status === undefined ? '状态待核实' : PAYROLL_STATUS[status] ?? status
  const payrollReady = payrollRead?.state === 'ready'
  const related = payrollReady ? payrollRead.rows.filter(item => text(item.run_id) === id) : undefined
  const people = related === undefined || related.length === 0
    ? undefined : new Set(related.map(item => text(item.employee_id)).filter(Boolean)).size
  const draft = related === undefined ? undefined : related.filter(item => text(item.status) === 'DRAFT').length
  const grossCents = related === undefined ? undefined : verifiedSalary(related)
  const gross = grossCents === undefined ? undefined : grossCents / 100
  const detailState = readStateLabel(payrollRead)
  const summary = payrollReady
    ? `${period ?? '期间待核实'} · ${people === undefined ? '人数待核实' : `${people} 人`}`
      + ` · ${draft === undefined ? '草稿明细待核实' : `${draft} 条草稿待复核`}`
    : `${period ?? '期间待核实'} · 工资明细${detailState}，人数与应发参考暂不展示`
  return {
    id: `payroll:${id}`,
    title: `工资批次 ${code}`,
    status: statusLabel,
    statusTone: status === undefined ? 'neutral' : STATUS_TONES[status] ?? 'neutral',
    ...(gross === undefined ? {} : { amount: money(gross), amountLabel: '应发参考' }),
    summary,
    meta: `批次 ${code} · 期间 ${period ?? '待核实'}${runType === undefined ? '' : ` · 类型 ${runType}`}`,
    fields: fieldsOf([
      ['批次号', code],
      ['期间', period],
      ['批次类型', runType],
      ['状态', statusLabel],
      ['覆盖人数', people === undefined ? undefined : `${people} 人`],
      ['草稿明细', draft === undefined ? undefined : `${draft} 条`],
      ['应发参考', money(gross)],
    ]),
    assistantContext: `当前对象：工资批次 ${code}（${period ?? '期间待核实'}，${statusLabel}）；`
      + `覆盖人数 ${people === undefined ? '待核实' : `${people} 人`}；明细 ${related === undefined ? detailState : `${related.length} 条`}`
      + `；草稿 ${draft === undefined ? '待核实' : `${draft} 条`}；应发参考 ${money(gross) ?? '待核实'}。`,
    assistantPrompts: ['这批工资还有哪些草稿未复核？', '汇总本月工资批次异常'],
  }
}

/**
 * 从财务快照中的工资数据生成批次列表，批次与明细分开展示安全字段。
 * @param evidence - 财务快照中的工资批次与明细读取结果。
 * @returns 工资批次页模型；受限、失败或未加载时保留状态说明。
 */
export function financePayrollView(evidence: ExpenditureEvidence | undefined): FinancePayrollBoard {
  const runs = evidence?.runs
  const state: FinanceState = runs?.state ?? 'loading'
  if (runs?.state !== 'ready') {
    return {
      state,
      stateLabel: STATE_TEXT[state],
      items: [],
      note: `工资批次${STATE_TEXT[state]}；个人薪酬明细不在财务工作台展开，请按人力动态资源权限核对。`,
    }
  }
  const rows = [...runs.rows].sort((left, right) => {
    const period = (text(right.period) ?? '').localeCompare(text(left.period) ?? '')
    return period === 0 ? (text(left.run_no) ?? '').localeCompare(text(right.run_no) ?? '') : period
  })
  const payrollRead = evidence?.payroll
  return {
    state: 'ready',
    stateLabel: STATE_TEXT.ready,
    items: rows.map(run => payrollItem(run, payrollRead)),
    note: payrollRead?.state === 'ready'
      ? '应发工资仅为核算参考，不等于实发金额或企业全成本；员工个人薪酬明细不在本页展开。'
      : `工资批次已就绪，工资明细${readStateLabel(payrollRead)}，人数与应发参考暂不展示。`,
  }
}

/**
 * 将工资批次对象上下文与用户问题合并为助手提示。
 * @param item - 当前选中的工资批次条目。
 * @param question - 用户输入的核对问题。
 * @returns 携带批次上下文与问题的提示文本。
 */
export function financePayrollPrompt(item: FinancePayrollItem, question: string): string {
  return `请基于以下工资批次对象回答问题或生成核对摘要。\n${item.assistantContext}\n\n问题：${question}`
}
