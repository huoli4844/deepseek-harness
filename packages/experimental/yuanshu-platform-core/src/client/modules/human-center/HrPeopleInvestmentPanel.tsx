/** 人员投入与负荷视图：面向 HRBP 汇总项目账号负荷、已批准工时、项目分布与计价成本，不审批工时明细。 */
import type { ArchiveCellTag, ArchiveColumn, ArchiveRow } from '../../shared/ArchiveTable.tsx'
import type { HumanDecisionBoard } from './decision-model.ts'
import { peopleInvestmentKpis } from './hr-workbench-viewmodel.ts'
import { HrArchiveTable } from './HrArchiveTable.tsx'
import css from './human-center.module.css'

const EMPTY = '— — —'

const PERSON_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'name', label: '人员（项目账号）', width: 150 },
  { key: 'projects', label: '当前项目分配', width: 220 },
  { key: 'load', label: '分配比例合计（%）', width: 140 },
  { key: 'hours', label: '已批准工时', width: 110 },
  { key: 'pending', label: '已提交待审工时', width: 130 },
  { key: 'issue', label: '负荷提示', width: 200 },
]

const PROJECT_COLUMNS: readonly ArchiveColumn[] = [
  { key: 'name', label: '项目', width: 180 },
  { key: 'people', label: '参与人数', width: 100 },
  { key: 'hours', label: '已批准工时', width: 110 },
  { key: 'cost', label: '计价成本（元）', width: 130 },
  { key: 'state', label: '数据状态', width: 220 },
]

function cellText(value: unknown): string | number {
  if (typeof value === 'number') return value
  if (typeof value === 'string' && value.trim() !== '') return value
  return EMPTY
}

function issueCell(value: unknown): ArchiveCellTag {
  if (typeof value !== 'string' || value === '') return { text: EMPTY, tone: 'muted' }
  if (value.includes('超过 100%')) return { text: value, tone: 'danger' }
  if (value.includes('尚未录入') || value.includes('未同步')) return { text: value, tone: 'muted' }
  if (value.includes('未见')) return { text: value, tone: 'warn' }
  if (value.includes('不完整') || value.includes('待核实')) return { text: value, tone: 'muted' }
  return { text: value, tone: 'success' }
}

function toneOf(tone: 'primary' | 'info' | 'warn'): 'accent' | 'warn' | undefined {
  if (tone === 'warn') return 'warn'
  return tone === 'primary' ? 'accent' : undefined
}

function hasProjectActivity(row: ArchiveRow): boolean {
  const hours = row.cells.hours
  const people = row.cells.people
  if (typeof hours === 'number' && hours > 0) return true
  if (typeof people === 'number' && people > 0) return true
  return typeof row.cells.state === 'string' && /权限受限|读取失败|数据待核实/u.test(row.cells.state)
}

/**
 * 渲染人员投入与负荷概览、人员负荷明细和项目投入分布。
 * @param props - 人力决策看板（含人员投入汇总、项目账号行与项目投入行）。
 * @returns 人员投入与负荷区块。
 */
export function HrPeopleInvestmentPanel({ board }: { readonly board: HumanDecisionBoard }) {
  const kpis = peopleInvestmentKpis(board.peopleInvestment)
  const personRows: readonly ArchiveRow[] = board.assignments.map(row => ({
    key: row.key,
    cells: {
      name: cellText(row.cells.name),
      projects: cellText(row.cells.projects),
      load: cellText(row.cells.load),
      hours: cellText(row.cells.hours),
      pending: cellText(row.cells.pending),
      issue: issueCell(row.cells.issue),
    },
  }))
  const projectRows: readonly ArchiveRow[] = board.projects.filter(hasProjectActivity).map(row => ({
    key: row.key,
    cells: {
      name: cellText(row.cells.name),
      people: cellText(row.cells.people),
      hours: cellText(row.cells.hours),
      cost: cellText(row.cells.cost),
      state: cellText(row.cells.state),
    },
  }))
  return <>
    <section className={css.panel} aria-label="人员投入与负荷概览">
      <header>
        <h2>人员投入与负荷</h2>
        <span>项目成员当前分配快照与所选期间已批准工时 · 来源：项目成员与工时记录</span>
      </header>
      <div className={css.hrIntroGrid}>
        {kpis.map(kpi => <div key={kpi.id} className={css.hrIntroStat} data-tone={toneOf(kpi.tone)}>
          <span>{kpi.label}</span>
          <strong>{kpi.value ?? EMPTY}</strong>
          <small>{kpi.detail}</small>
        </div>)}
      </div>
      {board.peopleInvestment.recordedHours === 0 && <p className={css.explanation} role="status">
        当前期间尚无已提交或已批准工时记录，人员工时与“未见工时”暂不判定；请确认项目成员是否已填报工时或数据是否已同步。
      </p>}
      <p className={css.explanation}>
        项目账号与员工档案未强关联，暂不能计算全员无项目人员；未见工时不能直接认定闲置。本视图用于 HRBP 核对人员负荷、项目分布与项目经历，不在此审批工时明细。
      </p>
    </section>
    <section className={css.panel} aria-label="人员投入与负荷明细">
      <header>
        <h2>人员投入与负荷明细</h2>
        <span>{`${board.coverage} · 分配比例为当前快照，工时为所选期间记录`}</span>
      </header>
      {personRows.length === 0
        ? <p className={css.explanation}>暂无可核实的人员项目投入数据。</p>
        : <HrArchiveTable columns={PERSON_COLUMNS} rows={personRows} initialSort={{ key: 'hours', direction: 'desc' }}
          ariaLabel="人员投入负荷明细分页" />}
    </section>
    <section className={css.panel} aria-label="项目投入分布">
      <header>
        <h2>项目投入分布</h2>
        <span>各项目参与人数、已批准工时与计价成本；未核实项保持占位</span>
      </header>
      {projectRows.length === 0
        ? <p className={css.explanation}>所选期间暂无有投入记录的项目；权限受限或待核实项目会在此列出。</p>
        : <HrArchiveTable columns={PROJECT_COLUMNS} rows={projectRows} initialSort={{ key: 'hours', direction: 'desc' }}
          ariaLabel="项目投入分布分页" />}
    </section>
  </>
}
