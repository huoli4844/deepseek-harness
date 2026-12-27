/** 双维评分与调用关系办理视图：按周期展示评分任务、调用关系与双维评分单。 */
import { useMemo } from 'react'
import type { ArchiveColumn, ArchiveRow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrArchiveTable } from './HrArchiveTable.tsx'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrViewToolbar } from './HrViewToolbar.tsx'
import { hrPerformanceScoring } from './hr-performance-scoring-viewmodel.ts'
import { matchesHrKeyword, matchesHrStatusLabel, schemaStatusOptions } from './hr-view-filter.ts'
import type { HrViewFilter } from './hr-view-filter.ts'
import type { HrOverviewPart, HrResourceSchema } from './hr-resource-model.ts'
import { overviewDerivedState, overviewPartNotice, useHrOverviewRows } from './useHrOverviewRows.ts'
import { useHrViewFilter } from './useHrViewFilter.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['performance-cycles', 'performance-assignments', 'performance-scores'] as const

const PART_LABELS: Readonly<Record<string, string>> = {
  'performance-cycles': '绩效周期',
  'performance-assignments': '绩效评分任务',
  'performance-scores': '绩效评分',
}

const ASSIGNMENT_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'employee', label: '被考核人', width: 130 },
  { key: 'scorer', label: '评分人', width: 130 },
  { key: 'scorerType', label: '评分人类型', width: 108 },
  { key: 'center', label: '业务中心', width: 120 },
  { key: 'weight', label: '权重', width: 88 },
  { key: 'status', label: '任务状态', width: 110 },
]

const SHEET_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'employee', label: '被考核人', width: 120 },
  { key: 'scorer', label: '评分人', width: 120 },
  { key: 'businessScore', label: '业务评分', width: 92 },
  { key: 'managementScore', label: '管理评分', width: 92 },
  { key: 'totalScore', label: '综合评分', width: 92 },
  { key: 'facts', label: '事实依据', width: 260 },
  { key: 'veto', label: '一票否决', width: 88 },
  { key: 'status', label: '评分状态', width: 100 },
  { key: 'submittedAt', label: '提交时间', width: 140 },
]

function rowsOf(part: HrOverviewPart | undefined) {
  return part?.state === 'ready' ? part.rows : undefined
}

/**
 * 渲染双维评分与调用关系：周期选择、任务统计、调用关系表和评分单表。
 * @param props - 资源 schema 映射。
 * @returns 双维评分与调用关系办理视图。
 */
export function HrPerformanceScoring({ schemaMap, cycleId, filter: controlledFilter, onFilterChange }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly cycleId?: string | undefined
  readonly filter?: HrViewFilter | undefined
  readonly onFilterChange?: ((filter: HrViewFilter) => void) | undefined
}) {
  const { parts, loading, reload } = useHrOverviewRows(RESOURCES)
  const [filter, changeFilter] = useHrViewFilter(controlledFilter, onFilterChange)
  const statusOptions = useMemo(() => schemaStatusOptions(schemaMap['performance-scores']), [schemaMap])
  const model = useMemo(() => hrPerformanceScoring({
    cycles: rowsOf(parts['performance-cycles']),
    assignments: rowsOf(parts['performance-assignments']),
    scores: rowsOf(parts['performance-scores']),
    schemaMap, cycleId,
  }), [parts, schemaMap, cycleId])
  const state = overviewDerivedState(parts, loading)
  const notice = overviewPartNotice(parts, PART_LABELS, '部分绩效数据不可用')
  const filteredAssignments = model.assignments.filter(row =>
    matchesHrKeyword(filter.keyword, [row.employee, row.scorer, row.scorerType, row.center, row.status])
    && (!filter.onlyAbnormal || row.statusRaw === 'PENDING'))
  const filteredSheets = model.sheets.filter(row =>
    matchesHrKeyword(filter.keyword, [row.employee, row.scorer, row.facts, row.status])
    && matchesHrStatusLabel(row.status, filter, statusOptions)
    && (!filter.onlyAbnormal || row.factsMissing || row.vetoFlag))
  const assignmentRows: readonly ArchiveRow[] = filteredAssignments.map(row => ({
    key: row.id,
    cells: {
      employee: row.employee, scorer: row.scorer, scorerType: row.scorerType,
      center: row.center, weight: row.weight, status: row.status,
    },
  }))
  const sheetRows: readonly ArchiveRow[] = filteredSheets.map(row => ({
    key: row.id,
    cells: {
      employee: row.employee, scorer: row.scorer, businessScore: row.businessScore,
      managementScore: row.managementScore, totalScore: row.totalScore,
      facts: { text: row.facts, tone: row.factsMissing ? 'warn' : 'muted' },
      veto: row.veto,
      status: row.status, submittedAt: row.submittedAt,
    },
  }))
  return <HrDerivedFrame title="双维评分与调用关系"
    description="按绩效周期查看评分任务、调用关系与双维评分单；催办、提交与锁定由后台流程处理。"
    state={state} reload={reload} loadingText="正在读取绩效评分数据…" deniedText="当前账号没有读取绩效评分数据的权限。">
    {notice !== undefined && <p className={css.hint} role="status">{notice}</p>}
    <p className={css.hint}>当前周期：{model.cycleLabel} · 状态：{model.cycleStatus}</p>
    <HrViewToolbar ariaLabel="双维评分筛选" filter={filter} onChange={changeFilter}
      statusOptions={statusOptions}
      resultText={`任务 ${filteredAssignments.length} 条 · 评分单 ${filteredSheets.length} 条`} />
    <div className={css.statGrid}>
      {model.stats.map(item => <div key={item.id} className={css.stat} data-tone={item.tone}>
        <span>{item.label}</span>
        <strong>{item.value}</strong>
        <small>{item.note}</small>
      </div>)}
    </div>
    <section className={css.panel} aria-label="评分任务与调用关系">
      <header className={css.header}>
        <div>
          <h2>评分任务与调用关系</h2>
          <p>任务中的评分人与权重来自绩效评分任务字段；未提供评分关系的员工不自动补造。</p>
        </div>
      </header>
      {filteredAssignments.length === 0
        ? <p className={css.message}>{model.assignments.length === 0 ? '当前周期暂无评分任务。' : '当前筛选条件下没有评分任务。'}</p>
        : <HrArchiveTable columns={ASSIGNMENT_COLUMNS} rows={assignmentRows} ariaLabel="评分任务分页"
          resetKey={`${filter.keyword}|${String(filter.onlyAbnormal)}|${cycleId ?? ''}`} />}
    </section>
    <section className={css.panel} aria-label="双维评分单">
      <header className={css.header}>
        <div>
          <h2>双维评分单</h2>
          <p>业务评分、管理评分、综合评分与事实依据按评分单字段展示；事实依据为空时以提示色标出。</p>
        </div>
      </header>
      {filteredSheets.length === 0
        ? <p className={css.message}>{model.sheets.length === 0 ? '当前周期暂无评分单。' : '当前筛选条件下没有评分单。'}</p>
        : <HrArchiveTable columns={SHEET_COLUMNS} rows={sheetRows} ariaLabel="评分单分页"
          resetKey={`${filter.keyword}|${filter.status}|${String(filter.onlyAbnormal)}|${cycleId ?? ''}`} />}
    </section>
    <p className={css.hint}>{model.riskNote}</p>
    <p className={css.hint}>{model.note}</p>
  </HrDerivedFrame>
}
