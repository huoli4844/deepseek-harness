/** 物资能力边界展示：呈现待确认接口说明与盘点单级已有字段，不伪造记录、不放写按钮。 */
import type { MaterialDiffView } from './material-boundary.ts'
import css from './material-workbench.module.css'

const REVIEW_PLANNED_FIELDS = ['到货单号', '评审状态', '评审人', '评审日期', '评审结论', '评审备注', '结算状态', '结算单号', '结算金额'] as const
const DIFF_PLANNED_FIELDS = ['盘点单标识', '库存记录标识', '物料', '仓库／库位', '账面数量', '实盘数量', '差异数量', '原因', '处理状态'] as const

function BoundaryList({ items }: { readonly items: readonly string[] }) {
  return <ul className={css.boundaryList}>{items.map(item => <li key={item}>{item}</li>)}</ul>
}

function diffStateText(state: MaterialDiffView['state']): string {
  return state === 'denied' ? '当前账号没有盘点单的读取权限。'
    : state === 'failure' ? '盘点单读取失败，请稍后重试或检查接口状态。'
      : '正在读取盘点单…'
}

/** 到货评审与结算子页：说明通用 JSON 请求字段待确认，不展示虚构评审或结算记录。 */
export function MaterialArrivalReviewNotice() {
  return <section className={css.boundaryPanel} aria-label="评审与结算">
    <header className={css.boundaryHead}>
      <h2>评审与结算</h2>
      <span className={css.boundaryBadge}>B 类 · 字段待确认</span>
    </header>
    <p className={css.boundaryLead}>接口/字段待确认（GenericJsonRequest）</p>
    <p className={css.boundaryText}>后台已提供到货评审与到货结算付款接口路径，但请求体仍为无固定字段的通用 JSON 请求，字段、枚举与状态流转尚未确认。</p>
    <BoundaryList items={[
      '当前不展示评审或结算记录，也不提供评审、结算写按钮，避免用推测字段伪造数据或产生无法校验的写入。',
      '到货收货不受影响，请继续在「到货记录」中核对并确认收货。',
      `待确认字段：${REVIEW_PLANNED_FIELDS.join('、')}；名称以正式接口契约为准。`,
    ]} />
  </section>
}

/** 盘点差异明细子页：说明缺少盘点明细只读接口，仅展示盘点单级已有字段。 */
export function MaterialDiffNotice({ view }: { readonly view: MaterialDiffView }) {
  return <section className={css.boundaryPanel} aria-label="差异明细">
    <header className={css.boundaryHead}>
      <h2>差异明细</h2>
      <span className={css.boundaryBadge}>C 类 · 待接入</span>
    </header>
    <p className={css.boundaryLead}>缺少盘点明细只读接口</p>
    <p className={css.boundaryText}>当前后台已提供盘点单列表与完成盘点接口，但缺少盘点明细行只读接口及逐行字段定义。接口确认前页面不展示虚构差异行，只展示盘点单级已有字段与能力边界。</p>
    <BoundaryList items={[
      `计划字段：${DIFF_PLANNED_FIELDS.join('、')}。`,
      '盘点单级已有字段：盘点项数、一致项数、差异项数、差异率；仅在接口返回该字段时显示，缺失字段不补零。',
      '差异编辑写入口需等待盘点明细契约确认后再设计，当前不提供模拟保存；盘点单完成仍请在「盘点单」中办理。',
    ]} />
    <section className={css.diffSummaries} aria-label="盘点单级已有字段">
      <h3>盘点单级已有字段</h3>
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
