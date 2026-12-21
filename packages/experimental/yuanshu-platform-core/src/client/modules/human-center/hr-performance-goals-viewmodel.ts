/** 月度目标与评分维度视图模型：按目标、评分单与维度字段展示目标确认和证据完整情况。 */
import { fieldDisplay, formatBps, referenceLabel, rowId, sameId, scalarText, statusRaw, statusText } from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import type {
  HrDeepStat,
  HrPerformanceDimensionRow,
  HrPerformanceGoalRow,
  HrPerformanceGoalsModel,
} from './hr-performance-deep-model.ts'

const EMPTY = '— — —'

/** 月度目标与评分维度输入：各资源数据块可能因权限或失败而缺失。 */
export interface HrPerformanceGoalsInput {
  readonly goals?: readonly HrRecordRow[] | undefined
  readonly dimensions?: readonly HrRecordRow[] | undefined
  readonly scores?: readonly HrRecordRow[] | undefined
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly cycleId?: string | undefined
}

function personOrDash(schema: HrResourceSchema | undefined, row: HrRecordRow, field: string, prefix: string): string {
  const reference = referenceLabel(row, field)
  if (reference !== undefined) return reference
  const value = fieldDisplay(schema, row, field)
  if (value === undefined || value === '') return '—'
  return value.startsWith(prefix) ? value : `${prefix} #${value}`
}

function stateLabel(schema: HrResourceSchema | undefined, row: HrRecordRow): string {
  return statusText(schema, row) ?? statusRaw(schema, row) ?? '状态未知'
}

function stat(id: string, label: string, value: string, note: string, tone: HrDeepStat['tone']): HrDeepStat {
  return { id, label, value, note, tone }
}

/**
 * 生成月度目标与评分维度模型；缺失维度说明或数据不可用时保留风险提示与占位。
 * @param input - 目标、评分维度、评分单与 schema。
 * @returns 月度目标与评分维度视图模型。
 */
export function hrPerformanceGoals(input: HrPerformanceGoalsInput): HrPerformanceGoalsModel {
  const goalSchema = input.schemaMap['performance-goals']
  const scoreSchema = input.schemaMap['performance-scores']
  const cycleId = input.cycleId === undefined || input.cycleId === '' ? undefined : input.cycleId
  const goals = input.goals === undefined ? undefined
    : cycleId === undefined ? input.goals : input.goals.filter(row => sameId(row.cycle_id, cycleId))
  const scores = input.scores === undefined ? undefined
    : cycleId === undefined ? input.scores : input.scores.filter(row => sameId(row.cycle_id, cycleId))
  const scoreById = new Map((scores ?? []).flatMap((row) => {
    const id = rowId(row)
    return id === undefined ? [] : [[id, row] as const]
  }))
  const dimensions = input.dimensions === undefined ? undefined
    : cycleId === undefined || input.scores === undefined ? input.dimensions
      : input.dimensions.filter((row) => {
        const scoreId = scalarText(row.score_id)
        return scoreId !== undefined && scoreById.has(scoreId)
      })
  const draft = goals?.filter(row => statusRaw(goalSchema, row) === 'DRAFT').length
  const submitted = goals?.filter(row => statusRaw(goalSchema, row) === 'SUBMITTED').length
  const confirmed = goals?.filter(row => statusRaw(goalSchema, row) === 'CONFIRMED').length
  const closed = goals?.filter(row => statusRaw(goalSchema, row) === 'CLOSED').length
  const missingEvidence = dimensions?.filter(row => scalarText(row.evidence) === undefined).length
  const stats: readonly HrDeepStat[] = [
    stat('goals', '月度目标', goals === undefined ? EMPTY : String(goals.length),
      '当前可见目标总数', goals === undefined ? 'neutral' : 'accent'),
    stat('draft', '草稿目标', draft === undefined ? EMPTY : String(draft),
      '目标状态为草稿', draft !== undefined && draft > 0 ? 'warn' : 'neutral'),
    stat('submitted', '待确认目标', submitted === undefined ? EMPTY : String(submitted),
      '目标状态为待确认', submitted !== undefined && submitted > 0 ? 'warn' : 'neutral'),
    stat('confirmed', '已确认目标', confirmed === undefined ? EMPTY : String(confirmed),
      '目标状态为已确认', confirmed === undefined ? 'neutral' : 'accent'),
    stat('closed', '已关闭目标', closed === undefined ? EMPTY : String(closed),
      '目标状态为已关闭', 'neutral'),
    stat('dimensions', '评分维度记录', dimensions === undefined ? EMPTY : String(dimensions.length),
      '绩效评分维度明细总数', dimensions === undefined ? 'neutral' : 'accent'),
    stat('missing-evidence', '缺证据维度', missingEvidence === undefined ? EMPTY : String(missingEvidence),
      '证据说明为空或缺失的维度', missingEvidence !== undefined && missingEvidence > 0 ? 'warn' : 'neutral'),
  ]
  const goalRows: readonly HrPerformanceGoalRow[] = (goals ?? []).map((row, index) => ({
    id: rowId(row) ?? `goal-${String(index)}`,
    employee: personOrDash(goalSchema, row, 'employee_id', '员工'),
    goalTitle: scalarText(row.goal_title) ?? '—',
    targetDescription: scalarText(row.target_description) ?? '—',
    baseline: scalarText(row.baseline_value) ?? '—',
    target: scalarText(row.target_value) ?? '—',
    measureUnit: scalarText(row.measure_unit) ?? '—',
    weight: formatBps(row.weight_bps) ?? '—',
    evidenceRequirement: scalarText(row.evidence_requirement) ?? '未填写',
    status: stateLabel(goalSchema, row),
    statusRaw: statusRaw(goalSchema, row) ?? '',
  }))
  const dimensionRows: readonly HrPerformanceDimensionRow[] = (dimensions ?? []).map((row, index) => {
    const score = scoreById.get(scalarText(row.score_id) ?? '')
    const employee = score === undefined ? '—' : personOrDash(scoreSchema, score, 'employee_id', '员工')
    const evidence = scalarText(row.evidence) ?? ''
    return {
      id: rowId(row) ?? `dimension-${String(index)}`,
      employee,
      dimensionCode: scalarText(row.dimension_code) ?? '—',
      dimensionName: scalarText(row.dimension_name) ?? '—',
      score: scalarText(row.score) ?? '—',
      weight: formatBps(row.weight_bps) ?? '—',
      evidence: evidence === '' ? '未填写' : evidence,
      evidenceMissing: evidence === '',
      sheetStatus: score === undefined ? '—' : stateLabel(scoreSchema, score),
      sheetStatusRaw: score === undefined ? '' : statusRaw(scoreSchema, score) ?? '',
    }
  })
  const issues: string[] = []
  if (goals === undefined) issues.push('月度目标数据不可用')
  if (dimensions === undefined) issues.push('评分维度数据不可用')
  if (draft !== undefined && draft > 0) issues.push(`${String(draft)} 个月度目标仍为草稿`)
  if (submitted !== undefined && submitted > 0) issues.push(`${String(submitted)} 个月度目标待确认`)
  if (missingEvidence !== undefined && missingEvidence > 0) issues.push(`${String(missingEvidence)} 条评分维度缺证据说明`)
  const riskNote = issues.length > 0 ? `${issues.join('；')}。`
    : (goals?.length ?? 0) === 0 && (dimensions?.length ?? 0) === 0
      ? '暂无月度目标与评分维度记录。' : '当前可见目标与评分维度未发现待确认或缺证据项。'
  return {
    stats,
    goals: goalRows,
    dimensions: dimensionRows,
    riskNote,
    note: '月度目标与评分维度按目标和评分维度资源字段只读展示；目标确认、评分提交与结果锁定由后台流程处理。',
  }
}
