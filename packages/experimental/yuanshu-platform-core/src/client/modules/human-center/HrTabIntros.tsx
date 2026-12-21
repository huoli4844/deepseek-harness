/** 人力页签的专题头部：招聘阶段与离职焦点；绩效与薪酬运行概览由独立容器承载。 */
import type { HumanRecordCount } from './records-source.ts'
import type { HumanBoard } from './model.ts'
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

/** 招聘与配置：展示候选人、录用单规模，并引导到办理视图与单据台账。 */
export function HrRecruitIntro({ counts }: { readonly counts?: readonly HumanRecordCount[] | undefined }) {
  return <section className={css.hrIntroSection} aria-label="招聘与配置阶段概览">
    <header><h2>招聘与配置</h2><span>候选人 → 应聘记录 → 面试 → 录用单；招聘进展与入职衔接在办理视图查看</span></header>
    <div className={css.hrIntroGrid}>
      <IntroStat label="候选人" value={countOf(counts, 'candidates')} note="招聘线索与候选人台账" tone="accent" />
      <IntroStat label="录用单" value={countOf(counts, 'offers')} note="录用确认与入职衔接" tone="accent" />
      <IntroStat label="招聘进展" value="办理视图" note="应聘阶段、面试待办与 Offer 带宽核对" tone="neutral" />
    </div>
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
