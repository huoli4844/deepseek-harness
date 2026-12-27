/** 薪酬科目明细办理视图：关联工资科目、员工工资明细与工资批次，展示来源与金额。 */
import { useMemo } from 'react'
import type { ArchiveColumn, ArchiveRow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrArchiveTable } from './HrArchiveTable.tsx'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrViewToolbar } from './HrViewToolbar.tsx'
import { hrPayrollComponents } from './hr-payroll-components-viewmodel.ts'
import { matchesHrKeyword, matchesHrStatusLabel, schemaStatusOptions } from './hr-view-filter.ts'
import type { HrViewFilter } from './hr-view-filter.ts'
import type { HrOverviewPart, HrResourceSchema } from './hr-resource-model.ts'
import { overviewDerivedState, overviewPartNotice, useHrOverviewRows } from './useHrOverviewRows.ts'
import { useHrViewFilter } from './useHrViewFilter.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['payroll-items', 'payroll-components', 'payroll-runs'] as const

const PART_LABELS: Readonly<Record<string, string>> = {
  'payroll-items': '员工工资明细',
  'payroll-components': '工资科目',
  'payroll-runs': '工资批次',
}

const COMPONENT_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'employee', label: '员工', width: 120 },
  { key: 'runLabel', label: '工资批次', width: 150 },
  { key: 'componentName', label: '科目名称', width: 150 },
  { key: 'componentCode', label: '科目编码', width: 120 },
  { key: 'amount', label: '金额', width: 120 },
  { key: 'sourceType', label: '来源类型', width: 120 },
  { key: 'sourceRef', label: '来源凭证', width: 150 },
  { key: 'status', label: '科目状态', width: 100 },
]

function rowsOf(part: HrOverviewPart | undefined) {
  return part?.state === 'ready' ? part.rows : undefined
}

/**
 * 渲染薪酬科目明细：汇总科目记录、非作废金额合计与未匹配明细，并展示明细表。
 * @param props - 资源 schema 映射。
 * @returns 薪酬科目明细办理视图。
 */
export function HrPayrollComponents({ schemaMap, period, filter: controlledFilter, onFilterChange }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
  readonly period?: string | undefined
  readonly filter?: HrViewFilter | undefined
  readonly onFilterChange?: ((filter: HrViewFilter) => void) | undefined
}) {
  const { parts, loading, reload } = useHrOverviewRows(RESOURCES)
  const [filter, changeFilter] = useHrViewFilter(controlledFilter, onFilterChange)
  const statusOptions = useMemo(() => schemaStatusOptions(schemaMap['payroll-components']), [schemaMap])
  const model = useMemo(() => hrPayrollComponents({
    items: rowsOf(parts['payroll-items']),
    components: rowsOf(parts['payroll-components']),
    runs: rowsOf(parts['payroll-runs']),
    schemaMap, period,
  }), [parts, schemaMap, period])
  const state = overviewDerivedState(parts, loading)
  const notice = overviewPartNotice(parts, PART_LABELS, '部分薪酬数据不可用')
  const filteredRows = model.rows.filter(row =>
    matchesHrKeyword(filter.keyword, [row.employee, row.runLabel, row.componentName,
      row.componentCode, row.amount, row.sourceType, row.sourceRef, row.status])
    && matchesHrStatusLabel(row.status, filter, statusOptions)
    && (!filter.onlyAbnormal || row.unmatched || row.statusRaw === 'VOIDED'))
  const rows: readonly ArchiveRow[] = filteredRows.map(row => ({
    key: row.id,
    cells: {
      employee: row.employee, runLabel: row.runLabel, componentName: row.componentName,
      componentCode: row.componentCode, amount: row.amount, sourceType: row.sourceType,
      sourceRef: row.sourceRef, status: row.status,
    },
  }))
  return <HrDerivedFrame title="薪酬科目明细"
    description="关联员工工资明细与工资批次，查看工资科目金额、来源与状态；重算、作废与锁定由后台流程处理。"
    state={state} reload={reload} loadingText="正在读取薪酬科目数据…" deniedText="当前账号没有读取薪酬科目数据的权限。">
    {notice !== undefined && <p className={css.hint} role="status">{notice}</p>}
    <HrViewToolbar ariaLabel="薪酬科目明细筛选" filter={filter} onChange={changeFilter}
      statusOptions={statusOptions} resultText={`筛选后 ${filteredRows.length} 条 / 共 ${model.rows.length} 条`} />
    <div className={css.statGrid}>
      {model.stats.map(item => <div key={item.id} className={css.stat} data-tone={item.tone}>
        <span>{item.label}</span>
        <strong>{item.value}</strong>
        <small>{item.note}</small>
      </div>)}
    </div>
    <section className={css.panel} aria-label="工资科目明细">
      <header className={css.header}>
        <div>
          <h2>工资科目明细</h2>
          <p>科目名称、编码、金额、来源类型与凭证按工资科目字段展示；未匹配到员工明细的科目计入上方统计提示。</p>
        </div>
      </header>
      {filteredRows.length === 0
        ? <p className={css.message}>{model.rows.length === 0 ? '暂无工资科目记录。' : '当前筛选条件下没有工资科目记录。'}</p>
        : <HrArchiveTable columns={COMPONENT_COLUMNS} rows={rows} ariaLabel="工资科目明细分页"
          resetKey={`${filter.keyword}|${filter.status}|${String(filter.onlyAbnormal)}|${filter.issue}|${period ?? ''}`} />}
    </section>
    <p className={css.hint}>{model.riskNote}</p>
    <p className={css.hint}>{model.note}</p>
  </HrDerivedFrame>
}
