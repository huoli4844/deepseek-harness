/** 月度目标与评分维度办理视图：展示目标确认状态、指标权重与维度证据完整情况。 */
import { useMemo } from 'react'
import type { ArchiveColumn, ArchiveRow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrArchiveTable } from './HrArchiveTable.tsx'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrViewToolbar } from './HrViewToolbar.tsx'
import { hrPerformanceGoals } from './hr-performance-goals-viewmodel.ts'
import { matchesHrKeyword, matchesHrStatusLabel, schemaStatusOptions } from './hr-view-filter.ts'
import type { HrViewFilter } from './hr-view-filter.ts'
import type { HrOverviewPart, HrResourceSchema } from './hr-resource-model.ts'
import { overviewDerivedState, overviewPartNotice, useHrOverviewRows } from './useHrOverviewRows.ts'
import { useHrViewFilter } from './useHrViewFilter.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['performance-goals', 'performance-score-dimensions', 'performance-scores'] as const

const PART_LABELS: Readonly<Record<string, string>> = {
  'performance-goals': '月度目标',
  'performance-score-dimensions': '评分维度',
  'performance-scores': '绩效评分',
}

const GOAL_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'employee', label: '被考核人', width: 120 },
  { key: 'goalTitle', label: '目标名称', width: 180 },
  { key: 'targetDescription', label: '目标描述', width: 220 },
  { key: 'baseline', label: '基线值', width: 90 },
  { key: 'target', label: '目标值', width: 90 },
  { key: 'measureUnit', label: '计量单位', width: 90 },
  { key: 'weight', label: '权重', width: 88 },
  { key: 'evidenceRequirement', label: '证据要求', width: 200 },
  { key: 'status', label: '目标状态', width: 100 },
]

const DIMENSION_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'employee', label: '被考核人', width: 120 },
  { key: 'dimensionCode', label: '维度编码', width: 120 },
  { key: 'dimensionName', label: '维度名称', width: 160 },
  { key: 'score', label: '维度得分', width: 92 },
  { key: 'weight', label: '权重', width: 88 },
  { key: 'evidence', label: '证据说明', width: 260 },
  { key: 'sheetStatus', label: '评分单状态', width: 100 },
]

function rowsOf(part: HrOverviewPart | undefined) {
  return part?.state === 'ready' ? part.rows : undefined
}

/**
 * 渲染月度目标与评分维度：目标确认统计、目标表和维度证据明细表。
 * @param props - 资源 schema 映射。
 * @returns 月度目标与评分维度办理视图。
 */
export function HrPerformanceGoals({ schemaMap, cycleId, filter: controlledFilter, onFilterChange }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly cycleId?: string | undefined
  readonly filter?: HrViewFilter | undefined
  readonly onFilterChange?: ((filter: HrViewFilter) => void) | undefined
}) {
  const { parts, loading, reload } = useHrOverviewRows(RESOURCES)
  const [filter, changeFilter] = useHrViewFilter(controlledFilter, onFilterChange)
  const statusOptions = useMemo(() => schemaStatusOptions(schemaMap['performance-goals']), [schemaMap])
  const model = useMemo(() => hrPerformanceGoals({
    goals: rowsOf(parts['performance-goals']),
    dimensions: rowsOf(parts['performance-score-dimensions']),
    scores: rowsOf(parts['performance-scores']),
    schemaMap, cycleId,
  }), [parts, schemaMap, cycleId])
  const state = overviewDerivedState(parts, loading)
  const notice = overviewPartNotice(parts, PART_LABELS, '部分绩效数据不可用')
  const filteredGoals = model.goals.filter(row =>
    matchesHrKeyword(filter.keyword, [row.employee, row.goalTitle, row.targetDescription,
      row.measureUnit, row.evidenceRequirement, row.status])
    && matchesHrStatusLabel(row.status, filter, statusOptions)
    && (!filter.onlyAbnormal || row.statusRaw === 'DRAFT' || row.statusRaw === 'SUBMITTED'))
  const filteredDimensions = model.dimensions.filter(row =>
    matchesHrKeyword(filter.keyword, [row.employee, row.dimensionCode, row.dimensionName,
      row.evidence, row.sheetStatus])
    && (!filter.onlyAbnormal || row.evidenceMissing || row.sheetStatusRaw === 'DRAFT'
      || row.sheetStatusRaw === 'RETURNED'))
  const goalRows: readonly ArchiveRow[] = filteredGoals.map(row => ({
    key: row.id,
    cells: {
      employee: row.employee, goalTitle: row.goalTitle, targetDescription: row.targetDescription,
      baseline: row.baseline, target: row.target, measureUnit: row.measureUnit,
      weight: row.weight, evidenceRequirement: row.evidenceRequirement, status: row.status,
    },
  }))
  const dimensionRows: readonly ArchiveRow[] = filteredDimensions.map(row => ({
    key: row.id,
    cells: {
      employee: row.employee, dimensionCode: row.dimensionCode, dimensionName: row.dimensionName,
      score: row.score, weight: row.weight,
      evidence: { text: row.evidence, tone: row.evidenceMissing ? 'warn' : 'muted' },
      sheetStatus: row.sheetStatus,
    },
  }))
  return <HrDerivedFrame title="月度目标与评分维度"
    description="查看月度目标确认状态与评分维度证据明细；目标确认与评分提交由后台流程处理。"
    state={state} reload={reload} loadingText="正在读取月度目标与评分维度…" deniedText="当前账号没有读取月度目标与评分维度的权限。">
    {notice !== undefined && <p className={css.hint} role="status">{notice}</p>}
    <HrViewToolbar ariaLabel="月度目标与评分维度筛选" filter={filter} onChange={changeFilter}
      statusOptions={statusOptions}
      resultText={`目标 ${filteredGoals.length} 条 · 维度 ${filteredDimensions.length} 条`} />
    <div className={css.statGrid}>
      {model.stats.map(item => <div key={item.id} className={css.stat} data-tone={item.tone}>
        <span>{item.label}</span>
        <strong>{item.value}</strong>
        <small>{item.note}</small>
      </div>)}
    </div>
    <section className={css.panel} aria-label="月度目标">
      <header className={css.header}>
        <div>
          <h2>月度目标</h2>
          <p>目标名称、描述、基线/目标值、权重与证据要求按目标字段展示。</p>
        </div>
      </header>
      {filteredGoals.length === 0
        ? <p className={css.message}>{model.goals.length === 0 ? '暂无月度目标记录。' : '当前筛选条件下没有月度目标。'}</p>
        : <HrArchiveTable columns={GOAL_COLUMNS} rows={goalRows} ariaLabel="月度目标分页"
          resetKey={`${filter.keyword}|${filter.status}|${String(filter.onlyAbnormal)}|${cycleId ?? ''}`} />}
    </section>
    <section className={css.panel} aria-label="评分维度">
      <header className={css.header}>
        <div>
          <h2>评分维度</h2>
          <p>维度得分、权重与证据说明按评分维度字段展示；证据为空时以提示色标出。</p>
        </div>
      </header>
      {filteredDimensions.length === 0
        ? <p className={css.message}>{model.dimensions.length === 0 ? '暂无评分维度记录。' : '当前筛选条件下没有评分维度。'}</p>
        : <HrArchiveTable columns={DIMENSION_COLUMNS} rows={dimensionRows} ariaLabel="评分维度分页"
          resetKey={`${filter.keyword}|${String(filter.onlyAbnormal)}|${cycleId ?? ''}`} />}
    </section>
    <p className={css.hint}>{model.riskNote}</p>
    <p className={css.hint}>{model.note}</p>
  </HrDerivedFrame>
}
