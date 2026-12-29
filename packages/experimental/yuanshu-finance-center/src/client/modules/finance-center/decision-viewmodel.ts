/** 财务管理投影；使用已核实项目与付款字段，不将预算差额、发票或申请额解释成利润与现金。 */
import type { ManagementPeriod } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { periodLabel } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { managementId, managementDate, managementMoneyCents } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessRecord } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveRow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceBoard } from './model.ts'
import type { FinanceDecisionBoard } from './decision-model.ts'
import type { DecisionIssue } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { financeMoney } from './presentation.ts'
import { projectBudgetState } from './finance-queue-helpers.ts'

const paymentStatuses: Readonly<Record<string, string>> = {
  pending: '待审批', approved: '已审批', paid: '已付款', rejected: '已驳回', draft: '草稿', cancelled: '已取消',
}
function number(value: unknown): number | undefined {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return undefined
  const result = Number(value)
  return Number.isFinite(result) && result >= 0 ? result : undefined
}
function paymentTotal(rows: readonly BusinessRecord[]): bigint | undefined {
  if (rows.some(row => row.currency !== 'CNY' || managementMoneyCents(row.apply_amount) === undefined)) return undefined
  return rows.reduce((sum, row) => sum + (managementMoneyCents(row.apply_amount) ?? 0n), 0n)
}
function projectRows(board: FinanceBoard): readonly ArchiveRow[] {
  return board.projects.map((row) => {
    const budget = row.budget?.amount, cost = row.cost?.amount
    const filter = projectBudgetState(row)
    const known = filter !== 'incomplete'
    const variance = known && budget != null && cost != null ? cost - budget : undefined
    const utilization = known && budget != null && cost != null && budget > 0n
      ? Number(cost * 10000n / budget) / 100 : undefined
    return { key: row.code, cells: { code: row.code, name: row.name, manager: row.managerName || '未登记负责人',
      budget: budget == null ? undefined : Number(budget) / 100, cost: cost == null ? undefined : Number(cost) / 100,
      variance: variance === undefined ? undefined : Number(variance) / 100, utilization,
      issue: !known ? '预算或成本待补齐' : filter === 'over' ? '成本已超预算' : '当前未超预算（非利润判断）',
      action: !known ? '补齐预算及成本核算' : filter === 'over' ? '复核超支原因与剩余完工投入' : '核对剩余工作与后续投入',
    } }
  })
}
function paymentRows(rows: readonly BusinessRecord[]): readonly ArchiveRow[] {
  return rows.map(row => ({ key: String(row.id), cells: { code: String(row.code ?? row.id),
    status: paymentStatuses[String(row.status)] ?? '状态待核实', currency: typeof row.currency === 'string' ? row.currency : '未登记币种',
    amount: number(row.apply_amount), paid: number(row.paid_amount),
    date: managementDate(row.created_at),
    applicant: managementId(row.applicant_user_id) ? `账号 #${managementId(row.applicant_user_id)}` : '未登记',
    action: row.status === 'pending' ? '核对依据、金额与审批责任人'
      : '核实付款计划、已付情况与资金安排；审批金额不是待付余额',
  } }))
}
/** 风险以可见完整数据为依据，混币种和缺失金额不生成合计。 */
export function financeDecisionBoard(board: FinanceBoard, month: string, mode: ManagementPeriod = 'month'): FinanceDecisionBoard {
  const projectReady = board.projectReadState === 'ready'
  const requestsReady = board.metrics.find(row => row.id === 'requests')?.state === 'ready'
  const pending = board.requests.filter(row => row.status === 'pending')
  const approved = board.requests.filter(row => row.status === 'approved')
  const over = board.projects.filter(row => projectBudgetState(row) === 'over')
  const incomplete = board.projects.filter(row => projectBudgetState(row) === 'incomplete')
  const pendingAmount = requestsReady ? paymentTotal(pending) : undefined
  const approvedAmount = requestsReady ? paymentTotal(approved) : undefined
  const metrics = [
    { label: '已识别超预算项目', value: projectReady ? String(over.length) : '— — —', hint: `当前快照；${incomplete.length} 个项目口径待补齐` },
    { label: '待审批申请金额', value: financeMoney(pendingAmount), hint: '元；仅人民币申请，非应付余额' },
    { label: '已审批申请金额', value: financeMoney(approvedAmount), hint: '元；未扣实付，非待支付余额' },
  ]
  const issues: DecisionIssue[] = [
    { key: 'budget', title: '项目成本控制', tone: over.length ? 'warn' : 'neutral',
      fact: projectReady ? `已识别 ${over.length} 个成本超预算项目，${incomplete.length} 个项目预算或成本待补齐`
        : '项目预算成本尚未完整读取', action: '优先复核超支原因和剩余完工投入；当前预算结余不能视为利润。' },
    { key: 'payments', title: '付款审批与资金安排', tone: pending.length || approved.length ? 'warn' : 'neutral',
      fact: requestsReady ? `${pending.length} 笔待审批、${approved.length} 笔已审批申请`
        : '付款申请未完整读取或权限受限', action: '核对业务依据、已付情况和付款计划，再决定审批与支付顺序。' },
    { key: 'cash', title: '资金安全暂不能判断', tone: 'neutral', fact: '尚缺可用资金、到期应收应付与刚性支出的一致口径',
      action: '补齐资金计划后再判断缺口，不用合同额、发票额或付款申请推算现金余额。' },
  ]
  const scope = '当前账号可见项目与单据；项目风险和审批状态为当前快照'
  const report = [`# 财务管理汇报（${periodLabel(month, mode)}）`, scope, '',
    ...metrics.map(row => `${row.label}：${row.value}（${row.hint}）`),
    '', '## 经营风险与建议', ...issues.map(row => `- ${row.title}：${row.fact}。建议：${row.action}`),
    '', '## 优先复核项目', ...over.map(row => `- ${row.code} ${row.name}：超预算 ${financeMoney((row.cost?.amount ?? 0n) - (row.budget?.amount ?? 0n))} 元；负责人 ${row.managerName || '未登记'}`),
    '', '## 数据边界', '合同额不等于收入；预算差额不等于利润；已审批申请金额不等于实际待付款。',
    '公司现金、回款账龄、收入确认和预计完工利润需正式财务口径，不根据单据数量推断。',
    '', '## 需要决策与责任安排', '请补充需批准事项、负责人和完成时间。'].join('\n')
  return { month: periodLabel(month, mode), scope, metrics, issues, projects: projectRows(board),
    payments: paymentRows([...pending, ...approved]), report }
}
