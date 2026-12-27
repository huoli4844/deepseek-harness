/** 改进任务与补救补发办理视图：展示改进任务状态、超期与补救补发批准字段。 */
import { useMemo } from 'react'
import type { ArchiveColumn, ArchiveRow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrArchiveTable } from './HrArchiveTable.tsx'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrViewToolbar } from './HrViewToolbar.tsx'
import { hrPerformanceRecovery } from './hr-performance-recovery-viewmodel.ts'
import { matchesHrKeyword } from './hr-view-filter.ts'
import type { HrViewFilter } from './hr-view-filter.ts'
import type { HrOverviewPart, HrResourceSchema } from './hr-resource-model.ts'
import { overviewDerivedState, overviewPartNotice, useHrOverviewRows } from './useHrOverviewRows.ts'
import { useHrViewFilter } from './useHrViewFilter.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['improvement-plans', 'improvement-tasks', 'performance-recoveries'] as const

const PART_LABELS: Readonly<Record<string, string>> = {
  'improvement-plans': '改进计划',
  'improvement-tasks': '改进任务',
  'performance-recoveries': '补救补发',
}

const TASK_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'planNo', label: '改进计划', width: 120 },
  { key: 'employee', label: '员工', width: 120 },
  { key: 'title', label: '任务标题', width: 180 },
  { key: 'taskType', label: '任务类型', width: 96 },
  { key: 'acceptanceStandard', label: '验收标准', width: 220 },
  { key: 'dueDate', label: '截止日期', width: 110 },
  { key: 'status', label: '任务状态', width: 110 },
  { key: 'evidenceRef', label: '证据凭证', width: 160 },
]

const RECOVERY_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'recoveryNo', label: '补发编号', width: 140 },
  { key: 'employee', label: '员工', width: 120 },
  { key: 'planNo', label: '改进计划', width: 120 },
  { key: 'deductionPeriod', label: '扣发月份', width: 96 },
  { key: 'deductionBase', label: '扣发基数', width: 110 },
  { key: 'annualCap', label: '年度上限', width: 110 },
  { key: 'requested', label: '申请金额', width: 110 },
  { key: 'approved', label: '批准金额', width: 110 },
  { key: 'redline', label: '红线', width: 76 },
  { key: 'eligibility', label: '认定结果', width: 100 },
  { key: 'status', label: '补发状态', width: 110 },
  { key: 'paidAt', label: '付款时间', width: 140 },
]

function rowsOf(part: HrOverviewPart | undefined) {
  return part?.state === 'ready' ? part.rows : undefined
}

/**
 * 渲染改进任务与补救补发：汇总改进执行、超期、待审批与批准金额。
 * @param props - 资源 schema 映射与可选今天日期。
 * @returns 改进任务与补救补发办理视图。
 */
export function HrPerformanceRecovery({ schemaMap, today, filter: controlledFilter, onFilterChange }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly today?: string | undefined
  readonly filter?: HrViewFilter | undefined
  readonly onFilterChange?: ((filter: HrViewFilter) => void) | undefined
}) {
  const { parts, loading, reload } = useHrOverviewRows(RESOURCES)
  const [filter, changeFilter] = useHrViewFilter(controlledFilter, onFilterChange)
  const model = useMemo(() => hrPerformanceRecovery({
    plans: rowsOf(parts['improvement-plans']),
    tasks: rowsOf(parts['improvement-tasks']),
    recoveries: rowsOf(parts['performance-recoveries']),
    schemaMap, today,
  }), [parts, schemaMap, today])
  const state = overviewDerivedState(parts, loading)
  const notice = overviewPartNotice(parts, PART_LABELS, '部分绩效数据不可用')
  const filteredTasks = model.tasks.filter(row =>
    matchesHrKeyword(filter.keyword, [row.planNo, row.employee, row.title, row.taskType,
      row.acceptanceStandard, row.dueDate, row.status, row.evidenceRef])
    && (!filter.onlyAbnormal || row.overdue || row.evidenceRef === '未填写'))
  const filteredRecoveries = model.recoveries.filter(row =>
    matchesHrKeyword(filter.keyword, [row.recoveryNo, row.employee, row.planNo, row.deductionPeriod,
      row.approved, row.eligibility, row.status, row.paidAt])
    && (!filter.onlyAbnormal || row.redline === '是'))
  const taskRows: readonly ArchiveRow[] = filteredTasks.map(row => ({
    key: row.id,
    cells: {
      planNo: row.planNo, employee: row.employee, title: row.title, taskType: row.taskType,
      acceptanceStandard: row.acceptanceStandard, dueDate: row.dueDate,
      status: { text: row.status, tone: row.overdue ? 'warn' : 'muted' },
      evidenceRef: row.evidenceRef === '未填写'
        ? { text: row.evidenceRef, tone: 'warn' } : row.evidenceRef,
    },
  }))
  const recoveryRows: readonly ArchiveRow[] = filteredRecoveries.map(row => ({
    key: row.id,
    cells: {
      recoveryNo: row.recoveryNo, employee: row.employee, planNo: row.planNo,
      deductionPeriod: row.deductionPeriod, deductionBase: row.deductionBase,
      annualCap: row.annualCap, requested: row.requested, approved: row.approved,
      redline: row.redline === '是' ? { text: row.redline, tone: 'warn' } : row.redline,
      eligibility: row.eligibility, status: row.status, paidAt: row.paidAt,
    },
  }))
  return <HrDerivedFrame title="改进任务与补救补发"
    description="查看改进任务执行、截止日超期与补救补发批准金额；审批、付款与通知由后台流程处理。"
    state={state} reload={reload} loadingText="正在读取改进任务与补救补发…" deniedText="当前账号没有读取改进任务与补救补发的权限。">
    {notice !== undefined && <p className={css.hint} role="status">{notice}</p>}
    <HrViewToolbar ariaLabel="改进任务与补救补发筛选" filter={filter} onChange={changeFilter}
      resultText={`任务 ${filteredTasks.length} 条 · 补发 ${filteredRecoveries.length} 条`} />
    <div className={css.statGrid}>
      {model.stats.map(item => <div key={item.id} className={css.stat} data-tone={item.tone}>
        <span>{item.label}</span>
        <strong>{item.value}</strong>
        <small>{item.note}</small>
      </div>)}
    </div>
    <section className={css.panel} aria-label="改进任务">
      <header className={css.header}>
        <div>
          <h2>改进任务</h2>
          <p>任务标题、验收标准、截止日期与证据凭证按改进任务字段展示；超期或未填写证据以提示色标出。</p>
        </div>
      </header>
      {filteredTasks.length === 0
        ? <p className={css.message}>{model.tasks.length === 0 ? '暂无改进任务记录。' : '当前筛选条件下没有改进任务。'}</p>
        : <HrArchiveTable columns={TASK_COLUMNS} rows={taskRows} ariaLabel="改进任务分页"
          resetKey={`${filter.keyword}|${String(filter.onlyAbnormal)}`} />}
    </section>
    <section className={css.panel} aria-label="补救与补发">
      <header className={css.header}>
        <div>
          <h2>补救与补发</h2>
          <p>申请金额、批准金额、年度上限与红线标记按补救补发字段展示；不推算未提供的金额。</p>
        </div>
      </header>
      {filteredRecoveries.length === 0
        ? <p className={css.message}>{model.recoveries.length === 0 ? '暂无补救补发记录。' : '当前筛选条件下没有补救补发记录。'}</p>
        : <HrArchiveTable columns={RECOVERY_COLUMNS} rows={recoveryRows} ariaLabel="补救补发分页"
          resetKey={`${filter.keyword}|${String(filter.onlyAbnormal)}`} />}
    </section>
    <p className={css.hint}>{model.riskNote}</p>
    <p className={css.hint}>{model.note}</p>
  </HrDerivedFrame>
}
