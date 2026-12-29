/** 物资能力边界展示：用业务语言说明暂未开放的评审结算与盘点明细，仅展示实际返回的盘点差异汇总，不伪造记录或写按钮。 */
import type { MaterialDiffView } from './material-boundary.ts'
import css from './material-workbench.module.css'

const REVIEW_PLANNED_FIELDS = ['到货单号', '评审状态', '评审人', '评审日期', '评审结论', '评审备注', '结算状态', '结算单号', '结算金额'] as const
const DIFF_PLANNED_FIELDS = ['盘点单标识', '库存记录标识', '物料', '仓库／库位', '账面数量', '实盘数量', '差异数量', '原因', '处理状态'] as const

function BoundaryList({ items }: { readonly items: readonly string[] }) {
  return <ul className={css.boundaryList}>{items.map(item => <li key={item}>{item}</li>)}</ul>
}

function diffStateText(state: MaterialDiffView['state']): string {
  return state === 'denied' ? '当前账号没有盘点单的读取权限。'
    : state === 'failure' ? '盘点单读取失败，请稍后重试。'
      : '正在读取盘点单…'
}

/** 到货评审与结算子页：说明评审结算功能暂未开放，不展示虚构评审或结算记录。 */
export function MaterialArrivalReviewNotice() {
  return <section className={css.boundaryPanel} aria-label="评审与结算">
    <header className={css.boundaryHead}>
      <h2>评审与结算</h2>
      <span className={css.boundaryBadge}>暂未开放</span>
    </header>
    <p className={css.boundaryLead}>到货评审与结算付款暂未开放线上办理</p>
    <p className={css.boundaryText}>系统已预留到货评审与结算付款的业务入口，相关表单字段与办理流程尚未在界面开放。</p>
    <BoundaryList items={[
      '当前不展示评审或结算记录，也不提供评审、结算按钮，避免展示未经确认的数据。',
      '到货收货不受影响，请继续在「到货记录」中核对并确认收货。',
      `后续可查看的信息：${REVIEW_PLANNED_FIELDS.join('、')}。`,
    ]} />
  </section>
}

/** 盘点差异明细子页：说明逐行差异暂未开放，仅展示盘点单实际返回的差异汇总字段。 */
export function MaterialDiffNotice({ view }: { readonly view: MaterialDiffView }) {
  return <section className={css.boundaryPanel} aria-label="差异明细">
    <header className={css.boundaryHead}>
      <h2>差异明细</h2>
      <span className={css.boundaryBadge}>明细暂未开放</span>
    </header>
    <p className={css.boundaryLead}>逐项物料差异暂未开放</p>
    <p className={css.boundaryText}>当前可查看各盘点单的差异汇总；逐项物料差异暂未开放。</p>
    <BoundaryList items={[
      `后续可查看的明细信息：${DIFF_PLANNED_FIELDS.join('、')}。`,
      '下方展示盘点单实际返回的盘点项数、一致项数、差异项数与差异率；字段缺失时不补零。',
      '差异调整暂不支持在此办理，盘点完成仍请在「盘点单」中办理。',
    ]} />
    <section className={css.diffSummaries} aria-label="盘点差异汇总">
      <h3>盘点差异汇总</h3>
      {view.state !== 'ready'
        ? <p className={css.boundaryText} role={view.state === 'failure' || view.state === 'denied' ? 'alert' : 'status'}>{diffStateText(view.state)}</p>
        : view.summaries.length > 0
          ? <div className={css.diffSummaryList}>{view.summaries.map(summary =>
            <article key={summary.id} className={css.diffSummary}>
              <h4>{summary.title}</h4>
              <dl className={css.fields}>{summary.fields.map(field =>
                <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
            </article>)}</div>
          : <p className={css.boundaryText}>{view.rowCount === 0 ? '当前没有盘点单记录。' : '当前盘点单未返回盘点项数、一致项数、差异项数与差异率字段。'}</p>}
    </section>
  </section>
}
