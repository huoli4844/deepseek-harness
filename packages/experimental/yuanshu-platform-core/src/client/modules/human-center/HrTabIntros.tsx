/** 各人力页签的专题头部：招聘阶段、员工全景、绩效培养、薪酬批次与离职焦点。 */
import type { HumanDecisionBoard } from './decision-model.ts'
import type { HumanRecordCount } from './records-source.ts'
import type { HumanBoard } from './model.ts'
import { HumanScreen } from './HumanScreen.tsx'
import css from './human-center.module.css'

function countOf(counts: readonly HumanRecordCount[] | undefined, resource: string): string {
  const row = counts?.find(item => item.resource === resource)
  if (row === undefined) return '—'
  if (row.state !== 'ready' || row.total === undefined) return row.state === 'denied' ? '权限受限' : '读取失败'
  return row.total.toLocaleString('zh-CN')
}

function cardValue(board: HumanBoard, label: string): string {
  return board.cards.find(card => card.label === label)?.value ?? '—'
}

function IntroStat({ label, value, note, tone = 'neutral' }: {
  readonly label: string
  readonly value: string
  readonly note: string
  readonly tone?: 'warn' | 'accent' | 'neutral'
}) {
  return <div className={css.hrIntroStat} data-tone={tone}><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
}

/** 招聘与入职：展示现有单据计数构成招聘到入职的阶段入口。 */
export function HrRecruitIntro({ counts }: { readonly counts?: readonly HumanRecordCount[] | undefined }) {
  return <section className={css.hrIntroSection} aria-label="招聘与入职阶段概览">
    <header><h2>招聘到入职</h2><span>候选人 → 录用单 → 入职任务；更多单据在下方切换</span></header>
    <div className={css.hrIntroGrid}>
      <IntroStat label="候选人" value={countOf(counts, 'candidates')} note="招聘线索与候选人台账" tone="accent" />
      <IntroStat label="录用单" value={countOf(counts, 'offers')} note="录用确认与待入职衔接" tone="accent" />
      <IntroStat label="入职任务" value={countOf(counts, 'onboarding-tasks')} note="材料核验、体检、背调等入职办理" tone="accent" />
    </div>
  </section>
}

/** 员工与合同：复用现有人员结构、司龄与最近变更作为辅助视图。 */
export function HrEmployeeOverview({ board, loading, error }: {
  readonly board: HumanBoard
  readonly loading: boolean
  readonly error: boolean
}) {
  return <HumanScreen board={board} records={[]} loading={loading} recordsLoading={false}
    error={error} showMetrics={false} section="people" />
}

/** 员工与合同：仅展示生命周期概览已确认的合同到期风险指标，不猜单条合同到期字段。 */
export function HrContractDueNotice({ board }: { readonly board: HumanBoard }) {
  const value = board.cards.find(card => card.label === '合同 60 天内到期')?.value
  const warn = value !== undefined && Number(value) > 0
  return <section className={css.hrIntroSection} aria-label="合同到期风险提示">
    <header>
      <h2>合同 60 天内到期</h2>
      <span className={css.hrTag} data-tone="accent">A · 生命周期概览指标</span>
    </header>
    <div className={css.hrIntroGrid}>
      <IntroStat label="合同 60 天内到期" value={value === undefined ? '— — —' : `${value} 份`}
        note={value === undefined ? '接口就绪 · 待抓样；不按单条记录推算到期日' : '来自员工生命周期概览的合同到期风险指标；单条合同到期日以 hr/schema 字段为准'}
        tone={warn ? 'warn' : 'neutral'} />
    </div>
  </section>
}

/** 绩效与培养：用现有单据统计提示两条主线的规模。 */
export function HrPerformanceIntro({ counts }: { readonly counts?: readonly HumanRecordCount[] | undefined }) {
  return <section className={css.hrIntroSection} aria-label="绩效与培养概览">
    <header><h2>绩效与培养</h2><span>绩效结果与培训记录为两条主线，周期、申诉、改进与继任在下方切换</span></header>
    <div className={css.hrIntroGrid}>
      <IntroStat label="绩效结果" value={countOf(counts, 'performance-results')} note="绩效评分与结果记录" tone="accent" />
      <IntroStat label="培训记录" value={countOf(counts, 'training-records')} note="培训指派与完成记录" tone="accent" />
    </div>
  </section>
}

function cellText(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value)
  if (typeof value === 'object' && value !== null) {
    const text: unknown = Reflect.get(value, 'text')
    if (typeof text === 'string') return text
  }
  return '—'
}

/** 薪酬核算：展示所选期间的工资批次概览，批次与明细在下方切换。 */
export function HrPayrollIntro({ payroll, month }: { readonly payroll: HumanDecisionBoard['payroll']; readonly month: string }) {
  const rows = payroll.slice(0, 6)
  return <section className={css.hrIntroSection} aria-label="薪酬核算概览">
    <header><h2>薪酬核算 · {month}</h2><span>批次与员工明细复核；应发工资不等于实发，财务支出在财务工作台查看</span></header>
    {rows.length === 0 ? <p className={css.hrNotice} role="status">所选期间暂无可核实的月度工资批次。</p>
      : <div className={css.hrPayrollRows}>{rows.map(row => <div key={String(row.key)} className={css.hrPayrollRow}>
        <strong>{cellText(row.cells.batch)}</strong>
        <span>{cellText(row.cells.period)}</span>
        <span className={css.hrTag} data-tone="accent">{cellText(row.cells.status)}</span>
        <span>人数 {cellText(row.cells.people)}</span>
        <span>应发 {cellText(row.cells.gross)}</span>
        <span>草稿 {cellText(row.cells.pending)}</span>
      </div>)}</div>}
  </section>
}

/** 离职交接：展示离职办理中、本月离职与离职单总量。 */
export function HrExitIntro({ board, counts }: { readonly board: HumanBoard; readonly counts?: readonly HumanRecordCount[] | undefined }) {
  return <section className={css.hrIntroSection} aria-label="离职交接近况">
    <header><h2>离职交接</h2><span>离职办理中与本月离职为当前焦点，交接任务与离职后跟踪在下方切换</span></header>
    <div className={css.hrIntroGrid}>
      <IntroStat label="离职办理中" value={cardValue(board, '离职办理中')} note="当前处于离职办理阶段的员工" tone="warn" />
      <IntroStat label="本月离职" value={cardValue(board, '本月离职')} note="本月生命周期口径的离职人数" tone="warn" />
      <IntroStat label="离职单" value={countOf(counts, 'offboardings')} note="离职单记录总数" tone="accent" />
    </div>
  </section>
}
