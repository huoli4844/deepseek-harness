/** 薪酬运行总览视图模型：基于工资批次、员工明细与差异任务字段生成发薪前核对与节点摘要；不访问网络或 React。 */
import {
  dateOnly, daysFromToday, fieldDisplay, formatCents, localDateText, numericValue, referenceLabel, rowId, sameId, scalarText, statusRaw,
  statusText, timestampText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import type {
  HrPayrollCheckItem,
  HrPayrollCheckState,
  HrPayrollKpi,
  HrPayrollMilestone,
  HrPayrollOverviewModel,
  HrPayrollPendingItem,
  HrPayrollRisk,
  HrPayrollTodoItem,
} from './hr-payroll-overview-model.ts'

const EMPTY = '— — —'
const TASK_CLOSED = new Set(['completed', 'archived', 'cancelled'])

/** 尚无正式接口的薪酬能力占位；只作 C 类展示，不推算数据。 */
export const HR_PAYROLL_PENDING: readonly HrPayrollPendingItem[] = [
  { id: 'payday', label: '发薪日与截止提醒', note: '来源：工资批次暂无发薪日字段' },
  { id: 'approval-bank', label: '审批与银行报盘', note: '来源：暂无正式接口' },
  { id: 'social-tax-benefit', label: '社保公积金、个税与奖金福利', note: '来源：暂无正式接口' },
]

/** 薪酬运行总览输入：各资源数据块可能因权限或失败而缺失。 */
export interface HrPayrollOverviewInput {
  readonly runs?: readonly HrRecordRow[] | undefined
  readonly items?: readonly HrRecordRow[] | undefined
  readonly tasks?: readonly HrRecordRow[] | undefined
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
  readonly period?: string | undefined
}

/** 薪酬处理风险项对应的发薪前校验筛选风险代码。 */
export const PAYROLL_RISK_BLOCKER_ISSUES: Readonly<Record<string, string>> = {
  coefficient: 'coefficient', gross: 'gross', variance: 'variance', tasks: 'tasks',
}

/** 发薪前校验视图支持的风险筛选代码到中文标签映射。 */
export const PAYROLL_BLOCKER_ISSUE_LABELS: Readonly<Record<string, string>> = {
  coefficient: '缺绩效系数', gross: '缺应发金额', variance: '非零差额', tasks: '待处理差异任务',
}

function emptyValue(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

function runLabel(row: HrRecordRow, schema: HrResourceSchema | undefined): string {
  const period = scalarText(row.period)?.slice(0, 7)
  const no = fieldDisplay(schema, row, 'run_no')
    ?? (typeof row.id === 'number' || typeof row.id === 'string' ? `批次 #${String(row.id)}` : '工资批次')
  return period === undefined || period === no ? no : `${period} · ${no}`
}

function joinParts(parts: readonly (string | undefined)[]): string {
  return parts.filter((part): part is string => part !== undefined && part !== '').join(' · ')
}

function employeeName(row: HrRecordRow, index: number): string {
  const reference = referenceLabel(row, 'employee_id')
  if (reference !== undefined) return reference
  const raw = scalarText(row.employee_id)
  return raw === undefined ? `员工 #${String(index + 1)}` : `员工 #${raw}`
}

const PAYROLL_TODO_ORDER: Readonly<Record<string, number>> = {
  缺绩效系数: 0, 缺应发金额: 1, 非零差额: 2, 差异任务待处理: 3,
}

function checkState(count: number | undefined): HrPayrollCheckState {
  if (count === undefined) return 'unknown'
  return count > 0 ? 'warn' : 'ok'
}

/**
 * 生成薪酬运行总览模型：最近工资批次、发薪前核对项、关键节点、风险与口径说明。
 * @param input - 工资批次、员工明细、差异任务、schema 与今天日期。
 * @returns 薪酬运行总览模型。
 */
export function hrPayrollOverview(input: HrPayrollOverviewInput): HrPayrollOverviewModel {
  const today = input.today ?? localDateText()
  const runSchema = input.schemaMap['payroll-runs']
  const taskSchema = input.schemaMap['payroll-variance-tasks']
  const runs = input.runs
  const periodFilter = input.period === undefined || input.period === '' ? undefined : input.period
  const candidates = runs === undefined ? undefined
    : periodFilter === undefined ? runs : runs.filter(row => scalarText(row.period)?.slice(0, 7) === periodFilter)
  const run = candidates === undefined ? undefined : [...candidates].sort((left, right) => {
    const period = (scalarText(right.period) ?? '').localeCompare(scalarText(left.period) ?? '')
    return period !== 0 ? period : (scalarText(right.run_no) ?? '').localeCompare(scalarText(left.run_no) ?? '')
  })[0]
  const items = input.items === undefined || run === undefined ? undefined
    : input.items.filter(item => sameId(item.run_id, run.id))
  const itemIds = new Set((items ?? []).flatMap((item) => {
    const id = rowId(item)
    return id === undefined ? [] : [id]
  }))
  const relatedTasks = input.tasks === undefined || items === undefined ? undefined
    : input.tasks.filter((task) => {
      const itemId = scalarText(task.payroll_item_id)
      return itemId !== undefined && itemIds.has(itemId)
    })
  const openTasks = relatedTasks?.filter(task => !TASK_CLOSED.has(statusRaw(taskSchema, task) ?? ''))
  const overdueTasks = openTasks?.filter((task) => {
    const deadline = dateOnly(task.deadline)
    return deadline !== undefined && (daysFromToday(deadline, today) ?? 0) < 0
  })
  const itemCount = items === undefined ? undefined : items.length
  const missingCoefficient = items === undefined ? undefined
    : items.filter(item => emptyValue(item.coefficient)).length
  const missingGross = items === undefined ? undefined : items.filter(item => emptyValue(item.gross_cents)).length
  const nonZeroVariance = items === undefined ? undefined : items.filter((item) => {
    const variance = numericValue(item.variance_cents)
    return variance !== undefined && variance !== 0
  }).length
  const allGrossKnown = items !== undefined && items.length > 0
    && items.every(item => numericValue(item.gross_cents) !== undefined && !emptyValue(item.gross_cents))
  const grossTotal = allGrossKnown
    ? items.reduce((sum, item) => sum + (numericValue(item.gross_cents) ?? 0), 0) : undefined
  const runStatus = run === undefined ? EMPTY : statusText(runSchema, run) ?? '状态未知'
  const checks: readonly HrPayrollCheckItem[] = run === undefined ? [] : [
    {
      id: 'items',
      label: '员工明细',
      state: items === undefined ? 'unknown' : items.length > 0 ? 'ok' : 'warn',
      detail: items === undefined ? '员工工资明细数据不可用' : `${String(items.length)} 条员工明细`,
      note: '仅统计关联当前工资批次的员工工资明细。',
    },
    {
      id: 'coefficient',
      label: '绩效系数',
      state: checkState(missingCoefficient),
      detail: `缺绩效系数 ${missingCoefficient === undefined ? EMPTY : String(missingCoefficient)} 条`,
      note: '系数为空或缺失的明细列入待核对。',
    },
    {
      id: 'gross',
      label: '应发金额',
      state: checkState(missingGross),
      detail: `缺应发金额 ${missingGross === undefined ? EMPTY : String(missingGross)} 条`,
      note: '存在缺金额明细时，应发合计不汇总。',
    },
    {
      id: 'variance',
      label: '差额明细',
      state: checkState(nonZeroVariance),
      detail: `非零差额 ${nonZeroVariance === undefined ? EMPTY : String(nonZeroVariance)} 条`,
      note: '差额按明细字段展示，复核与调整由后台流程处理。',
    },
    {
      id: 'tasks',
      label: '差异处理任务',
      state: openTasks === undefined ? 'unknown' : openTasks.length > 0 ? 'warn' : 'ok',
      detail: openTasks === undefined ? '工资差异处理数据不可用'
        : `关联任务 ${String(relatedTasks?.length ?? 0)} 条 · 待处理 ${String(openTasks.length)} 条`,
      note: '仅统计关联当前批次明细且状态未关闭的任务；超期按任务截止日与今天比较。',
    },
  ]
  const kpis: readonly HrPayrollKpi[] = [
    {
      id: 'run',
      label: '当前批次',
      value: run === undefined ? EMPTY : scalarText(run.period)?.slice(0, 7) ?? runLabel(run, runSchema),
      note: run === undefined
        ? (runs === undefined ? '工资批次读取失败或权限受限' : '暂无工资批次记录')
        : `${runLabel(run, runSchema)} · ${runStatus}`,
      tone: run === undefined ? 'neutral' : 'accent',
    },
    {
      id: 'items',
      label: '计薪人数',
      value: run !== undefined && itemCount !== undefined ? String(itemCount) : EMPTY,
      note: '当前批次员工工资明细数',
      tone: run !== undefined && itemCount !== undefined ? 'accent' : 'neutral',
    },
    {
      id: 'gross',
      label: '已登记应发合计',
      value: grossTotal === undefined ? EMPTY : `${formatCents(grossTotal) ?? EMPTY} 元`,
      note: grossTotal !== undefined ? '全部明细均有应发金额'
        : items === undefined ? '员工工资明细不可用' : '存在缺金额或暂无明细，不汇总',
      tone: grossTotal !== undefined ? 'accent' : 'neutral',
    },
    {
      id: 'missing-coefficient',
      label: '缺绩效系数',
      value: missingCoefficient === undefined ? EMPTY : String(missingCoefficient),
      note: '员工工资明细系数为空',
      tone: missingCoefficient !== undefined && missingCoefficient > 0 ? 'warn' : 'neutral',
    },
    {
      id: 'missing-gross',
      label: '缺应发金额',
      value: missingGross === undefined ? EMPTY : String(missingGross),
      note: '员工工资明细应发工资为空或缺失',
      tone: missingGross !== undefined && missingGross > 0 ? 'warn' : 'neutral',
    },
    {
      id: 'variance',
      label: '非零差额',
      value: nonZeroVariance === undefined ? EMPTY : String(nonZeroVariance),
      note: '差额字段不为 0 的明细',
      tone: nonZeroVariance !== undefined && nonZeroVariance > 0 ? 'warn' : 'neutral',
    },
    {
      id: 'tasks',
      label: '待处理差异任务',
      value: openTasks === undefined ? EMPTY : String(openTasks.length),
      note: openTasks === undefined ? '工资差异处理数据不可用'
        : `关联当前批次明细 · 超期 ${overdueTasks === undefined ? EMPTY : String(overdueTasks.length)} 条`,
      tone: openTasks !== undefined && openTasks.length > 0 ? 'warn' : 'neutral',
    },
  ]
  const milestones: readonly HrPayrollMilestone[] = run === undefined ? [] : [
    ['reviewed', '复核时间', 'reviewed_at'], ['confirmed', '确认时间', 'confirmed_at'],
    ['delivered', '交付时间', 'delivered_at'], ['paid', '发放时间', 'paid_at'],
  ].map(([id, label, field]) => {
    const value = timestampText(run[field ?? ''])
    return { id: id ?? '', label: label ?? '', value: value ?? '未登记', done: value !== undefined }
  })
  const risks: HrPayrollRisk[] = []
  const addRisk = (key: string, label: string, count: number | undefined, note: string): void => {
    if (count === undefined || count <= 0) return
    risks.push({ key, label, value: `${String(count)} 条`, note, tone: 'warn' })
  }
  addRisk('coefficient', '缺绩效系数', missingCoefficient, '系数为空或缺失，需在绩效结果或员工工资明细中核实。')
  addRisk('gross', '缺应发金额', missingGross, '应发金额为空或缺失，当前批次应发合计不汇总。')
  addRisk('variance', '非零差额', nonZeroVariance, '员工工资明细差额不为 0，需核对差异原因与处理结果。')
  if (openTasks !== undefined && openTasks.length > 0) {
    const overdue = overdueTasks?.length ?? 0
    risks.push({
      key: 'tasks', label: '差异任务待处理', value: `${String(openTasks.length)} 条`,
      note: overdue > 0 ? `其中 ${String(overdue)} 条已超过任务截止日。` : '关联当前批次明细，尚未关闭。', tone: 'warn',
    })
  }
  const riskNote = run === undefined ? '暂无工资批次，无法判断发薪前风险。'
    : items === undefined ? '员工工资明细数据不可用，发薪前风险判断不完整。'
      : risks.length === 0 ? '当前批次未发现缺绩效系数、缺应发金额、非零差额或待处理差异任务。' : ''
  const todoRunText = run === undefined ? undefined : runLabel(run, runSchema)
  const todos: HrPayrollTodoItem[] = []
  if (items !== undefined) for (const [index, item] of items.entries()) {
    const recordId = rowId(item)
    const id = recordId ?? String(index)
    const target = employeeName(item, index)
    const recordPart = recordId === undefined ? {} : { recordId }
    if (emptyValue(item.coefficient)) {
      todos.push({ key: `coefficient-${id}`, type: '缺绩效系数', target,
        detail: joinParts([todoRunText, '绩效系数为空，需核实员工工资明细']),
        resource: 'payroll-items', keyword: '', ...recordPart, actionLabel: '查看明细', tone: 'warn' })
    }
    if (emptyValue(item.gross_cents)) {
      todos.push({ key: `gross-${id}`, type: '缺应发金额', target,
        detail: joinParts([todoRunText, '应发金额为空，当前批次应发合计不汇总']),
        resource: 'payroll-items', keyword: '', ...recordPart, actionLabel: '查看明细', tone: 'warn' })
    }
    const variance = numericValue(item.variance_cents)
    if (variance !== undefined && variance !== 0) {
      todos.push({ key: `variance-${id}`, type: '非零差额', target,
        detail: joinParts([todoRunText, `差额 ${formatCents(variance) ?? EMPTY} 元，需核对差异原因与处理结果`]),
        resource: 'payroll-items', keyword: '', ...recordPart, actionLabel: '查看明细', tone: 'warn' })
    }
  }
  const itemById = new Map((items ?? []).flatMap((item) => {
    const id = rowId(item)
    return id === undefined ? [] : [[id, item] as const]
  }))
  if (openTasks !== undefined) for (const [index, task] of openTasks.entries()) {
    const id = rowId(task) ?? String(index)
    const itemId = scalarText(task.payroll_item_id)
    const item = itemId === undefined ? undefined : itemById.get(itemId)
    const taskNo = fieldDisplay(taskSchema, task, 'task_no')
    const taskTitle = fieldDisplay(taskSchema, task, 'title')
    const deadline = timestampText(task.deadline)
    const deadlineDate = dateOnly(task.deadline)
    const overdue = deadlineDate !== undefined && (daysFromToday(deadlineDate, today) ?? 0) < 0
    const target = item === undefined ? `明细 #${itemId ?? '—'}`
      : employeeName(item, index)
    todos.push({ key: `task-${id}`, type: '差异任务待处理', target,
      detail: joinParts([taskNo, taskTitle, deadline === undefined ? undefined : `截止 ${deadline}${overdue ? '（已超期）' : ''}`]),
      resource: 'payroll-variance-tasks', keyword: scalarText(task.task_no) ?? '',
      ...(rowId(task) === undefined ? {} : { recordId: rowId(task) }), actionLabel: '查看差异任务', tone: 'warn' })
  }
  todos.sort((left, right) => (PAYROLL_TODO_ORDER[left.type] ?? 9) - (PAYROLL_TODO_ORDER[right.type] ?? 9)
    || left.target.localeCompare(right.target, 'zh-CN'))
  const todosComplete = items !== undefined && relatedTasks !== undefined
  const todoNote = todos.length > 0 ? ''
    : run === undefined ? '暂无工资批次，无法生成待办清单。'
      : items === undefined ? '员工工资明细数据不可用，待办清单可能不完整。'
        : !todosComplete ? '工资差异处理数据不可用，待办清单可能不完整。'
          : '当前批次未发现缺绩效系数、缺应发金额、非零差额或待处理差异任务。'
  const rules = [
    '发薪前核对项按当前工资批次、员工明细与差异任务字段派生，仅作为核对提示，不替代后台锁定、审批与发放校验。',
    '应发合计只在全部明细均有应发金额时汇总；存在缺金额明细或暂无明细时显示占位。',
    '关键节点按时间字段是否登记展示，不推断审批或发放流程顺序；发薪日、银行账号校验与报盘审批暂无正式字段或接口。',
  ]
  const varianceReview = run === undefined ? undefined : fieldDisplay(runSchema, run, 'variance_review_status')
  if (varianceReview !== undefined) rules.unshift(`差异复核状态：${varianceReview}（来源：工资批次字段）`)
  return {
    runTitle: run === undefined ? '暂无工资批次' : runLabel(run, runSchema),
    runStatus,
    hasRun: run !== undefined,
    checks,
    kpis,
    milestones,
    risks,
    riskNote,
    todos,
    todoNote,
    rules,
    pending: HR_PAYROLL_PENDING,
  }
}
