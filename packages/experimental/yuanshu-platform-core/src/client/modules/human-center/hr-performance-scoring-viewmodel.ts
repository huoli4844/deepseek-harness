/** 双维评分与调用关系视图模型：按绩效周期筛选评分任务、评分单与调用关系；不访问网络或 React。 */
import {
  fieldDisplay, formatBps, referenceLabel, rowId, sameId, scalarText, statusRaw, statusText, timestampText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import type {
  HrDeepStat,
  HrPerformanceScoringModel,
  HrScoringAssignmentRow,
  HrScoringCycleOption,
  HrScoringSheetRow,
} from './hr-performance-deep-model.ts'

const EMPTY = '— — —'

/** 双维评分与调用关系输入：各资源数据块可能因权限或失败而缺失。 */
export interface HrPerformanceScoringInput {
  readonly cycles?: readonly HrRecordRow[] | undefined
  readonly assignments?: readonly HrRecordRow[] | undefined
  readonly scores?: readonly HrRecordRow[] | undefined
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly cycleId?: string | undefined
}

function emptyText(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
}

function booleanLabel(value: unknown): string {
  if (value === true || value === 'true') return '是'
  if (value === false || value === 'false') return '否'
  return '—'
}

function cycleLabelOf(row: HrRecordRow, schema: HrResourceSchema | undefined): string {
  const period = scalarText(row.period)?.slice(0, 7)
  const id = rowId(row)
  const no = fieldDisplay(schema, row, 'cycle_no') ?? (id === undefined ? '绩效周期' : `周期 #${id}`)
  return period === undefined || period === no ? no : `${period} · ${no}`
}

function personLabel(row: HrRecordRow, schema: HrResourceSchema | undefined, field: string, prefix: string): string {
  const reference = referenceLabel(row, field)
  if (reference !== undefined) return reference
  const raw = fieldDisplay(schema, row, field) ?? scalarText(row[field])
  return raw === undefined || raw === '' ? '—' : raw.startsWith(prefix) ? raw : `${prefix} #${raw}`
}

function rawStatus(schema: HrResourceSchema | undefined, row: HrRecordRow): string {
  return statusRaw(schema, row) ?? ''
}

function stateLabel(schema: HrResourceSchema | undefined, row: HrRecordRow): string {
  return statusText(schema, row) ?? statusRaw(schema, row) ?? '状态未知'
}

function stat(id: string, label: string, value: string, note: string, tone: HrDeepStat['tone']): HrDeepStat {
  return { id, label, value, note, tone }
}

/**
 * 生成双维评分与调用关系模型；周期缺失时按全部可见任务展示并给出提示。
 * @param input - 绩效周期、评分任务、评分单、schema 与选中周期。
 * @returns 评分任务与调用关系视图模型。
 */
export function hrPerformanceScoring(input: HrPerformanceScoringInput): HrPerformanceScoringModel {
  const cycleSchema = input.schemaMap['performance-cycles']
  const assignmentSchema = input.schemaMap['performance-assignments']
  const scoreSchema = input.schemaMap['performance-scores']
  const cycles = input.cycles
  const sortedCycles = cycles === undefined ? undefined : [...cycles].sort((left, right) => {
    const period = (scalarText(right.period) ?? '').localeCompare(scalarText(left.period) ?? '')
    return period !== 0 ? period : (scalarText(right.cycle_no) ?? '').localeCompare(scalarText(left.cycle_no) ?? '')
  })
  const cycleOptions: readonly HrScoringCycleOption[] = (sortedCycles ?? []).flatMap((row) => {
    const value = rowId(row)
    return value === undefined ? [] : [{ value, label: cycleLabelOf(row, cycleSchema) }]
  })
  const chosen = sortedCycles?.find(row => sameId(row.id, input.cycleId)) ?? sortedCycles?.[0]
  const cycleId = rowId(chosen) ?? ''
  const cycleLabel = sortedCycles === undefined ? '绩效周期不可用'
    : chosen === undefined ? '暂无绩效周期' : cycleLabelOf(chosen, cycleSchema)
  const cycleStatus = chosen === undefined ? '— — —' : stateLabel(cycleSchema, chosen)
  const scopedAssignments = input.assignments === undefined ? undefined
    : cycleId === '' ? input.assignments : input.assignments.filter(row => sameId(row.cycle_id, cycleId))
  const scopedScores = input.scores === undefined ? undefined
    : cycleId === '' ? input.scores : input.scores.filter(row => sameId(row.cycle_id, cycleId))
  const pendingAssignments = scopedAssignments?.filter(row => rawStatus(assignmentSchema, row) === 'PENDING').length
  const submittedAssignments = scopedAssignments?.filter(row => rawStatus(assignmentSchema, row) === 'SUBMITTED').length
  const lockedAssignments = scopedAssignments?.filter(row => rawStatus(assignmentSchema, row) === 'LOCKED').length
  const factsMissing = scopedScores?.filter(row => emptyText(row.facts)).length
  const draftSheets = scopedScores?.filter(row => rawStatus(scoreSchema, row) === 'DRAFT').length
  const vetoCount = scopedScores?.filter(row => booleanLabel(row.veto_flag) === '是').length
  const stats: readonly HrDeepStat[] = [
    stat('assignments', '评分任务', scopedAssignments === undefined ? EMPTY : String(scopedAssignments.length),
      cycleId === '' ? '按全部可见任务统计' : `当前周期 · ${cycleLabel}`, scopedAssignments === undefined ? 'neutral' : 'accent'),
    stat('pending', '待评分任务', pendingAssignments === undefined ? EMPTY : String(pendingAssignments),
      '任务状态为待评分', pendingAssignments !== undefined && pendingAssignments > 0 ? 'warn' : 'neutral'),
    stat('submitted', '已提交任务', submittedAssignments === undefined ? EMPTY : String(submittedAssignments),
      '任务状态为已提交', 'neutral'),
    stat('locked', '已锁定任务', lockedAssignments === undefined ? EMPTY : String(lockedAssignments),
      '任务状态为已锁定', 'neutral'),
    stat('sheets', '评分单', scopedScores === undefined ? EMPTY : String(scopedScores.length),
      '当前周期双维评分单数量', scopedScores === undefined ? 'neutral' : 'accent'),
    stat('draft-sheets', '草稿评分单', draftSheets === undefined ? EMPTY : String(draftSheets),
      '状态为草稿的评分单', draftSheets !== undefined && draftSheets > 0 ? 'warn' : 'neutral'),
    stat('facts-missing', '缺事实依据', factsMissing === undefined ? EMPTY : String(factsMissing),
      '事实依据为空或缺失的评分单', factsMissing !== undefined && factsMissing > 0 ? 'warn' : 'neutral'),
    stat('veto', '一票否决', vetoCount === undefined ? EMPTY : String(vetoCount),
      '评分单标记为一票否决', vetoCount !== undefined && vetoCount > 0 ? 'warn' : 'neutral'),
  ]
  const assignments: readonly HrScoringAssignmentRow[] = (scopedAssignments ?? []).map((row, index) => ({
    id: rowId(row) ?? `assignment-${String(index)}`,
    employee: personLabel(row, assignmentSchema, 'employee_id', '员工'),
    scorer: personLabel(row, assignmentSchema, 'scorer_user_id', '评分人'),
    scorerType: fieldDisplay(assignmentSchema, row, 'scorer_type') ?? '—',
    center: scalarText(row.center_code) ?? '—',
    weight: formatBps(row.weight_bps) ?? '—',
    status: stateLabel(assignmentSchema, row),
    statusRaw: rawStatus(assignmentSchema, row),
  }))
  const assignmentById = new Map((input.assignments ?? []).flatMap((row) => {
    const id = rowId(row)
    return id === undefined ? [] : [[id, row] as const]
  }))
  const sheets: readonly HrScoringSheetRow[] = (scopedScores ?? []).map((row, index) => {
    const assignment = assignmentById.get(scalarText(row.assignment_id) ?? '')
    const ownEmployee = referenceLabel(row, 'employee_id')
    const rawEmployee = scalarText(row.employee_id)
    const assignmentRef = assignment === undefined ? undefined : referenceLabel(assignment, 'employee_id')
    const assignmentRaw = assignment === undefined ? undefined : scalarText(assignment.employee_id)
    const employee = ownEmployee ?? assignmentRef
      ?? (rawEmployee === undefined ? undefined : `员工 #${rawEmployee}`)
      ?? (assignmentRaw === undefined ? undefined : `员工 #${assignmentRaw}`)
    const scorerRef = assignment === undefined ? undefined : referenceLabel(assignment, 'scorer_user_id')
    const scorerRaw = assignment === undefined ? undefined : scalarText(assignment.scorer_user_id)
    const scorer = scorerRef ?? (scorerRaw === undefined ? '—' : `评分人 #${scorerRaw}`)
    const facts = scalarText(row.facts) ?? ''
    return {
      id: rowId(row) ?? `sheet-${String(index)}`,
      employee: employee ?? '—',
      scorer,
      businessScore: scalarText(row.business_score) ?? '—',
      managementScore: scalarText(row.management_score) ?? '—',
      totalScore: scalarText(row.total_score) ?? '—',
      facts: facts === '' ? '未填写' : facts,
      factsMissing: facts === '',
      veto: booleanLabel(row.veto_flag),
      vetoFlag: booleanLabel(row.veto_flag) === '是',
      status: stateLabel(scoreSchema, row),
      statusRaw: rawStatus(scoreSchema, row),
      submittedAt: timestampText(row.submitted_at) ?? '—',
    }
  })
  const issues: string[] = []
  if (input.assignments === undefined) issues.push('评分任务数据不可用')
  if (input.scores === undefined) issues.push('评分单数据不可用')
  if (factsMissing !== undefined && factsMissing > 0) issues.push(`${String(factsMissing)} 条评分单缺事实依据`)
  if (vetoCount !== undefined && vetoCount > 0) issues.push(`${String(vetoCount)} 条评分单一票否决`)
  const riskNote = issues.length > 0 ? `${issues.join('；')}。`
    : (scopedAssignments?.length ?? 0) === 0 && (scopedScores?.length ?? 0) === 0
      ? '当前周期暂无评分任务与评分单。' : '当前周期未发现缺事实依据或一票否决的评分单。'
  return {
    cycleOptions,
    cycleId,
    cycleLabel,
    cycleStatus,
    stats,
    assignments,
    sheets,
    riskNote,
    note: '评分任务、调用关系与双维评分按绩效评分任务和评分资源字段只读展示；评分提交、催办通知与等级锁定由后台流程处理。',
  }
}
