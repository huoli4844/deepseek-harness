/** 绩效运行总览视图模型：基于绩效周期、结果、申诉与改进计划字段生成运行摘要；不访问网络或 React。 */
import {
  dateOnly, daysFromToday, fieldDisplay, formatBps, localDateText, numericValue, rowId, sameId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import type { HumanRecordCount } from './records-source.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import type {
  HrPerformanceKpi,
  HrPerformanceOverviewModel,
  HrPerformancePendingItem,
  HrPerformanceRisk,
  HrPerformanceStage,
} from './hr-performance-overview-model.ts'

const EMPTY = '— — —'

/** 尚无正式接口的绩效能力占位；只作 C 类展示，不推算数据。 */
export const HR_PERFORMANCE_PENDING: readonly HrPerformancePendingItem[] = [
  { id: 'follow-up', label: '催办记录与通知渠道', note: '来源：暂无正式接口' },
  { id: 'grade-config', label: '等级系数区间配置', note: '来源：暂无正式接口' },
  { id: 'center-rubric', label: '分中心评分模板配置', note: '来源：暂无正式接口' },
]

/** 绩效运行总览输入：各资源数据块可能因权限或失败而缺失。 */
export interface HrPerformanceOverviewInput {
  readonly cycles?: readonly HrRecordRow[] | undefined
  readonly results?: readonly HrRecordRow[] | undefined
  readonly appeals?: readonly HrRecordRow[] | undefined
  readonly plans?: readonly HrRecordRow[] | undefined
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly counts?: readonly HumanRecordCount[] | undefined
  readonly today?: string | undefined
  readonly cycleId?: string | undefined
}

/** 绩效处理风险项对应的目标办理视图与筛选风险代码。 */
export const PERFORMANCE_RISK_REVIEW_ISSUES: Readonly<Record<string, string>> = {
  unconfirmed: 'unconfirmed',
  'missing-coefficient': 'missing-coefficient',
  'spread-warning': 'spread',
  veto: 'veto',
}

/** 绩效结果确认视图支持的风险筛选代码到中文标签映射。 */
export const PERFORMANCE_REVIEW_ISSUE_LABELS: Readonly<Record<string, string>> = {
  unconfirmed: '未确认结果',
  'missing-coefficient': '缺绩效系数',
  spread: '评分差异预警',
  veto: '一票否决',
}

function emptyValue(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

function booleanFlag(value: unknown): boolean | undefined {
  if (value === true || value === false) return value
  if (value === 'true' || value === 'false') return value === 'true'
  return undefined
}

function countOf(counts: readonly HumanRecordCount[] | undefined, resource: string): string {
  const row = counts?.find(item => item.resource === resource)
  if (row === undefined) return '—'
  if (row.state !== 'ready' || row.total === undefined) return row.state === 'denied' ? '权限受限' : '读取失败'
  return row.total.toLocaleString('zh-CN')
}

function cycleLabel(row: HrRecordRow, schema: HrResourceSchema | undefined): string {
  const id = typeof row.id === 'number' || typeof row.id === 'string' ? String(row.id) : ''
  const no = fieldDisplay(schema, row, 'cycle_no') ?? (id === '' ? '绩效周期' : `周期 #${id}`)
  const period = scalarText(row.period)?.slice(0, 7)
  return period === undefined || period === no ? no : `${no} · ${period}`
}

function stageOf(id: string, label: string, start: string | undefined, end: string | undefined,
  today: string): HrPerformanceStage {
  const startDays = start === undefined ? undefined : daysFromToday(start, today)
  const endDays = end === undefined ? undefined : daysFromToday(end, today)
  const dateText = start !== undefined && end !== undefined ? `${start} 至 ${end}`
    : end !== undefined ? `截止 ${end}` : start !== undefined ? `自 ${start}` : '日期未登记'
  if (startDays === undefined && endDays === undefined) {
    return { id, label, dateText, state: 'unknown', stateLabel: '日期未登记', remaining: EMPTY }
  }
  if (startDays !== undefined && startDays > 0) {
    return { id, label, dateText, state: 'pending', stateLabel: '未开始', remaining: `距开始 ${String(startDays)} 天` }
  }
  if (endDays !== undefined && endDays < 0) {
    return { id, label, dateText, state: 'done', stateLabel: '已过截止', remaining: `已过 ${String(-endDays)} 天` }
  }
  if (endDays !== undefined) {
    const remaining = endDays === 0 ? '今日截止' : `剩余 ${String(endDays)} 天`
    return { id, label, dateText, state: 'current', stateLabel: '进行中', remaining }
  }
  return { id, label, dateText, state: 'current', stateLabel: '进行中', remaining: '未设置截止日' }
}

/**
 * 生成绩效运行总览模型：当前周期、时间节点、结果统计、待处理风险与口径说明。
 * @param input - 各绩效资源行、schema、培训记录计数与今天日期。
 * @returns 绩效运行总览模型。
 */
export function hrPerformanceOverview(input: HrPerformanceOverviewInput): HrPerformanceOverviewModel {
  const today = input.today ?? localDateText()
  const cycleSchema = input.schemaMap['performance-cycles']
  const resultSchema = input.schemaMap['performance-results']
  const cycles = input.cycles
  const results = input.results
  const appeals = input.appeals
  const plans = input.plans
  const sortedCycles = cycles === undefined ? undefined : [...cycles].sort((left, right) => {
    const period = (scalarText(right.period) ?? '').localeCompare(scalarText(left.period) ?? '')
    return period !== 0 ? period : (scalarText(right.cycle_no) ?? '').localeCompare(scalarText(left.cycle_no) ?? '')
  })
  const cycle = sortedCycles === undefined ? undefined
    : sortedCycles.find(row => sameId(row.id, input.cycleId)) ?? sortedCycles[0]
  const label = cycle === undefined ? '' : cycleLabel(cycle, cycleSchema)
  const cycleStatus = cycle === undefined ? EMPTY : statusText(cycleSchema, cycle) ?? '状态未知'
  const scoped = results === undefined ? undefined
    : cycle === undefined ? results : results.filter(row => sameId(row.cycle_id, cycle.id))
  const resultCount = scoped?.length
  const unconfirmed = scoped === undefined ? undefined
    : scoped.filter(row => statusRaw(resultSchema, row) !== 'CONFIRMED').length
  const missingCoefficient = scoped === undefined ? undefined
    : scoped.filter(row => emptyValue(row.coefficient)).length
  const calibrated = scoped === undefined ? undefined
    : scoped.filter(row => !emptyValue(row.calibration_reason) || !emptyValue(row.calibration_score)).length
  const spread = scoped === undefined ? undefined
    : scoped.filter(row => booleanFlag(row.spread_warning) === true).length
  const veto = scoped === undefined ? undefined
    : scoped.filter(row => booleanFlag(row.veto_flag) === true).length
  const appealTotal = appeals === undefined ? undefined : appeals.length
  const appealDecisionFields = appeals !== undefined
    && (appeals.length === 0 || appeals.some(row => Object.hasOwn(row, 'decision') || Object.hasOwn(row, 'decided_at')))
  const pendingAppeals = appeals === undefined ? undefined
    : appeals.length === 0 ? 0 : appealDecisionFields
      ? appeals.filter(row => emptyValue(row.decision) && emptyValue(row.decided_at)).length : undefined
  const planFields = plans !== undefined
    && (plans.length === 0 || plans.some(row => Object.hasOwn(row, 'acknowledged_at') || Object.hasOwn(row, 'evaluated_at')))
  const pendingPlans = plans === undefined ? undefined
    : plans.length === 0 ? 0 : planFields
      ? plans.filter(row => emptyValue(row.acknowledged_at) || emptyValue(row.evaluated_at)).length : undefined
  const appealNote = appeals === undefined ? '绩效申诉读取失败或权限受限'
    : pendingAppeals === undefined ? `共 ${String(appealTotal ?? 0)} 件 · 未提供处理结论字段`
      : `共 ${String(appealTotal ?? 0)} 件 · 待处理 ${String(pendingAppeals)} 件`
  const kpis: readonly HrPerformanceKpi[] = [
    {
      id: 'cycle',
      label: '当前周期',
      value: cycle === undefined ? EMPTY : scalarText(cycle.period)?.slice(0, 7) ?? label,
      note: cycle === undefined
        ? (cycles === undefined ? '绩效周期读取失败或权限受限' : '暂无绩效周期记录')
        : `状态：${cycleStatus}`,
      tone: cycle === undefined ? 'neutral' : 'accent',
    },
    {
      id: 'results',
      label: '绩效结果',
      value: resultCount === undefined ? EMPTY : String(resultCount),
      note: results === undefined ? '绩效结果读取失败或权限受限'
        : cycle === undefined ? '未取得周期，按全部可见结果统计' : `当前周期 ${label}`,
      tone: resultCount === undefined ? 'neutral' : 'accent',
    },
    {
      id: 'unconfirmed',
      label: '未确认结果',
      value: unconfirmed === undefined ? EMPTY : String(unconfirmed),
      note: '结果状态不是已确认',
      tone: unconfirmed !== undefined && unconfirmed > 0 ? 'warn' : 'neutral',
    },
    {
      id: 'missing-coefficient',
      label: '缺绩效系数',
      value: missingCoefficient === undefined ? EMPTY : String(missingCoefficient),
      note: '系数为空或缺失',
      tone: missingCoefficient !== undefined && missingCoefficient > 0 ? 'warn' : 'neutral',
    },
    {
      id: 'calibrated',
      label: '改档记录',
      value: calibrated === undefined ? EMPTY : String(calibrated),
      note: '存在校准分或校准原因',
      tone: 'neutral',
    },
    {
      id: 'spread-warning',
      label: '评分差异预警',
      value: spread === undefined ? EMPTY : String(spread),
      note: '结果标记为差异预警',
      tone: spread !== undefined && spread > 0 ? 'warn' : 'neutral',
    },
    {
      id: 'veto',
      label: '一票否决',
      value: veto === undefined ? EMPTY : String(veto),
      note: '结果标记为一票否决',
      tone: veto !== undefined && veto > 0 ? 'warn' : 'neutral',
    },
    {
      id: 'appeals',
      label: '绩效申诉',
      value: appealTotal === undefined ? EMPTY : String(appealTotal),
      note: appealNote,
      tone: pendingAppeals !== undefined && pendingAppeals > 0 ? 'warn' : 'neutral',
    },
    {
      id: 'training',
      label: '培训记录',
      value: countOf(input.counts, 'training-records'),
      note: '培训记录台账总数',
      tone: 'neutral',
    },
  ]
  const risks: HrPerformanceRisk[] = []
  const addRisk = (key: string, label: string, count: number | undefined, note: string): void => {
    if (count === undefined || count <= 0) return
    risks.push({ key, label, value: `${String(count)} 项`, note, tone: 'warn' })
  }
  addRisk('unconfirmed', '未确认结果', unconfirmed, '结果状态不是已确认，请按后台流程完成确认。')
  addRisk('missing-coefficient', '缺绩效系数', missingCoefficient, '系数为空可能影响绩效工资核算，请核实绩效结果字段。')
  addRisk('spread-warning', '评分差异预警', spread, '结果字段标记为差异预警，请核对校准材料。')
  addRisk('veto', '一票否决', veto, '结果字段标记为一票否决，请核实事实依据与处理记录。')
  addRisk('appeals', '申诉待处理', pendingAppeals, '申诉尚未填写处理结论或处理时间，请跟进复核。')
  addRisk('plans', '改进计划待处理', pendingPlans, '改进计划尚未登记确认或评估时间，请跟进落实。')
  const riskNote = results === undefined
    ? '绩效结果数据不可用，风险判断不完整；申诉与改进计划风险仅按可用字段展示。'
    : risks.length === 0 ? '当前可见绩效结果未发现缺系数、未确认、差异预警、一票否决或待处理申诉/改进计划。' : ''
  const stages = cycle === undefined ? [] : [
    stageOf('target', '目标确认', undefined, dateOnly(cycle.target_due_date), today),
    stageOf('scoring', '双维评分', dateOnly(cycle.scoring_start_date), dateOnly(cycle.scoring_end_date), today),
    stageOf('calibration', '汇总校准', undefined, dateOnly(cycle.calibration_end_date), today),
    stageOf('feedback', '反馈申诉', undefined, dateOnly(cycle.feedback_end_date), today),
  ]
  const rules: string[] = []
  const callerBps = numericValue(cycle?.caller_score_weight_bps)
  const managerBps = numericValue(cycle?.manager_score_weight_bps)
  if (callerBps !== undefined && managerBps !== undefined && callerBps >= 0 && managerBps >= 0) {
    const callerText = formatBps(callerBps)
    const managerText = formatBps(managerBps)
    if (callerText !== undefined && managerText !== undefined) {
      rules.push(`评分权重：调用人 ${callerText} · 直接上级 ${managerText}（来源：绩效周期字段）`)
    }
  }
  rules.push(
    '进度节点按当前周期日期与今天（北京时间）比较，仅表示时间窗口，不代表评分或审批已完成。',
    '风险统计口径：未确认＝结果状态不是已确认；缺系数＝系数为空；改档＝存在校准分或校准原因；差异预警与一票否决按布尔字段统计。',
    '申诉待处理按处理结论与处理时间缺失统计；改进计划待处理按确认或评估时间缺失统计；字段缺失时不下结论。',
    '双维评分、调用关系、月度目标、评分维度、改进任务与补救补发在办理视图按现有资源只读展示；催办记录、等级系数配置与分中心模板配置保留待接入。',
  )
  return {
    cycleTitle: cycle === undefined ? '暂无绩效周期' : label,
    cycleStatus,
    hasCycle: cycle !== undefined,
    cycleId: cycle === undefined ? '' : rowId(cycle) ?? '',
    stages,
    stageNote: cycle === undefined ? '当前没有可展示的绩效周期日期。'
      : '节点状态按周期日期与今天比较，仅表示时间窗口，不代表评分或审批已完成。',
    kpis,
    risks,
    riskNote,
    rules,
    pending: HR_PERFORMANCE_PENDING,
  }
}
