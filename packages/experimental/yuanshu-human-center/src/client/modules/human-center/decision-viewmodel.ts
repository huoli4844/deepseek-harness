/** 人力决策投影；将生命周期、薪酬和项目证据整理为事实与建议，不访问平台或网络。 */
import type { ManagementPeriod } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { periodLabel } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HumanBoard } from './model.ts'
import type { HumanDecisionBoard, HumanDecisionSnapshot, HumanPeopleInvestment } from './decision-model.ts'
import type { DecisionIssue } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveRow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { businessObject } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { projectInvestment } from './project-investment-viewmodel.ts'
import { payrollDecision } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { assignmentDecision } from './assignment-viewmodel.ts'

const states: Readonly<Record<string, string>> = {
  PROBATION: '试用期', REGULAR: '正式在职', CHANGING: '变动中', RESIGNING: '离职办理中',
}
function amount(value: number | undefined): string {
  return value === undefined ? '— — —' : (value / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function issue(board: HumanBoard, label: string, action: string): DecisionIssue {
  const value = board.cards.find(card => card.label === label)?.value
  const count = value === undefined ? undefined : Number(value)
  return { key: label, title: label, tone: count !== undefined && count > 0 ? 'warn' : 'neutral',
    fact: count === undefined ? '尚未取得可核实数据' : `${value} 人`, action }
}
/** 从项目分配与项目投入行汇总 HRBP 关注的人员负荷指标；数据未就绪时保留 undefined。 */
function peopleInvestmentSummary(
  assignments: ReturnType<typeof assignmentDecision>,
  projects: readonly ArchiveRow[],
  projectRead: HumanDecisionSnapshot['projects'] | undefined,
  totalProjects: number,
): HumanPeopleInvestment {
  const ready = projectRead?.state === 'ready'
  const projectData = ready ? projectRead.data : []
  const membersComplete = ready && projectData.every(project => project.members.state === 'ready')
  const complete = ready && projectData.every(project => project.members.state === 'ready' && project.labor.state === 'ready')
  const loads = assignments.rows.map(row => row.cells.load)
  const overloaded = !membersComplete ? undefined : loads.length === 0 ? 0
    : loads.every((value): value is number => typeof value === 'number')
      ? loads.filter(value => value > 100).length : undefined
  const knownCosts = projects.flatMap(row => typeof row.cells.cost === 'number' ? [row.cells.cost] : [])
  return {
    accounts: complete ? assignments.rows.length : undefined,
    overloaded,
    idle: assignments.absent,
    hours: assignments.hours,
    recordedHours: assignments.recordedHours,
    cost: knownCosts.length > 0 ? knownCosts.reduce((sum, value) => sum + value, 0) : undefined,
    costProjects: knownCosts.length,
    totalProjects: ready ? totalProjects : 0,
    coverage: assignments.coverage,
  }
}

/** 人员与账号不强行按编号关联；未知数据不生成低效或闲置结论。 */
export function humanDecisionBoard(board: HumanBoard, snapshot: HumanDecisionSnapshot | undefined, month: string, mode: ManagementPeriod = 'month'): HumanDecisionBoard {
  const payroll = payrollDecision(snapshot, month, mode)
  const assignments = assignmentDecision(snapshot?.projects, month, mode)
  const projectRows = projectInvestment(snapshot?.projects, month, mode)
  const peopleInvestment = peopleInvestmentSummary(assignments, projectRows,
    snapshot?.projects, snapshot?.projects.state === 'ready' ? snapshot.projects.data.length : 0)
  const people = snapshot?.people.state === 'ready' ? snapshot.people.data.filter(row => String(row.status) in states).map((row) => {
    const labels = businessObject(row._reference_labels) ? row._reference_labels : {}
    const name = typeof labels.employee_id === 'string' ? labels.employee_id : `员工 #${String(row.employee_id)}`
    return { key: String(row.id), cells: { name, number: typeof row.employee_no === 'string' ? row.employee_no : undefined,
      status: states[String(row.status)], key: row.key_position_flag === true ? '关键岗位' : row.key_position_flag === false ? '普通岗位' : '岗位标记待核实',
      onboard: typeof row.onboard_date === 'string' ? row.onboard_date.slice(0, 10) : undefined,
      due: typeof row.next_lifecycle_due === 'string' ? row.next_lifecycle_due.slice(0, 10) : undefined } }
  }) : []
  const noHoursData = assignments.recordedHours === 0
  const issues: DecisionIssue[] = [
    { key: 'labor', title: '已分配人员的工时证据', tone: noHoursData ? 'neutral' : assignments.absent ? 'warn' : 'neutral',
      fact: assignments.absent === undefined ? '项目数据未完整取得，暂不判断无投入人员'
        : noHoursData ? `所选期间尚无已提交或已批准工时记录（${assignments.absent} 名已分配成员暂不判定未见工时）`
          : `${assignments.absent} 名当前项目成员在所选期间未见已提交工时`,
      action: noHoursData ? '请确认项目成员是否已填报工时，或工时数据是否已同步。' : '请项目负责人核对实际投入与填报；未见记录不等于闲置。' },
    issue(board, '试用期评估逾期', '安排评估责任人补齐结论，核实转正计划。'),
    issue(board, '合同 60 天内到期', '核对续签意向与关键岗位替补，提前安排处理。'),
    { key: 'payroll', title: '工资核算与支出预测', tone: payroll.rows.some(row => Number(row.cells.pending) > 0) ? 'warn' : 'neutral',
      fact: payroll.rows.length ? `所选期间 ${payroll.rows.length} 个可见月度工资批次；已登记应发 ${amount(payroll.gross)} 元`
        : '所选期间工资尚无可核实金额', action: '先复核草稿、差异和覆盖人员；应发工资不含企业社保福利等全成本，也不代表实付。' },
  ]
  const metrics = [
    { label: '当前在职', value: board.cards.find(card => card.label === '全部在职')?.value ?? '— — —', hint: '当前生命周期状态，不是历史月末人数' },
    { label: '期间已批准项目工时', value: assignments.hours?.toLocaleString('zh-CN') ?? '— — —', hint: '小时；仅所选期间与可见项目' },
    { label: '已登记应发工资', value: amount(payroll.gross), hint: '元；包含草稿，非实际发放' },
    { label: '已复核应发工资', value: amount(payroll.reviewed), hint: '元；已确认批次中的已复核或锁定明细' },
    { label: '工资覆盖员工', value: payroll.staff === undefined ? '— — —' : String(payroll.staff), hint: '去重员工数，非全员覆盖率' },
  ]
  const state = (value: string | undefined) => value === 'ready' ? '已读取' : value === 'denied' ? '权限受限' : value === 'failure' ? '读取失败' : '加载中'
  const coverage = `当前账号可见范围 · ${assignments.coverage} · 档案${state(snapshot?.people.state)} / 工资批次${state(snapshot?.runs.state)} / 工资明细${state(snapshot?.payroll.state)}`
  const report = [`# 人力管理汇报（${periodLabel(month, mode)}）`, coverage, '', ...metrics.map(item => `${item.label}：${item.value}（${item.hint}）`),
    '', '## 需要管理层关注', ...issues.map(item => `- ${item.title}：${item.fact}。建议：${item.action}`),
    '', '## 统计边界', '项目分配为当前快照，工时按所选期间。员工档案与项目账号尚缺正式关联，不跨编号推测。',
    '应填工时规则、职能工作归属、企业社保福利与月末预测待补齐，暂不能判断全员工时完整率、闲置率或公司总人力成本。',
    '', '## 需要决策与责任安排', '请补充需批准事项、负责人和完成时间。'].join('\n')
  return { month: periodLabel(month, mode), coverage, metrics, issues, people, projects: projectRows,
    assignments: assignments.rows, payroll: payroll.rows, peopleInvestment, report }
}
