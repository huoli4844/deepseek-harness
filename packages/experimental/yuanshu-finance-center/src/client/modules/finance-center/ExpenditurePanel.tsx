/** 期间支出与工资参考：只消费核对后的金额，经营参考不重复累加。 */
import { ChartView } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ChartSpec } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ExpenditureBoard } from './expenditure-model.ts'
import { financeMoney } from './presentation.ts'
import css from './finance-center.module.css'

/** 展示期间支出、分类图表与工资等经营覆盖说明。 */
export function ExpenditurePanel({ board }: { readonly board: ExpenditureBoard }) {
  const chart: ChartSpec | undefined = board.categories.length ? { kind: 'bar', compact: true, stacked: false,
    title: '支出分类', unit: '元', data: { labels: board.categories.map(row => row.name), series: [
      { name: '已支出', values: board.categories.map(row => Number(row.paid) / 100) },
      { name: '待支出', values: board.categories.map(row => Number(row.pending) / 100) },
    ] } } : undefined
  const metrics = [
    { key: 'paid', tone: 'info', label: '已支出', value: board.paid.amount, note: board.paid.note },
    { key: 'pending', tone: 'warn', label: '待支出', value: board.pending.amount, note: board.pending.note },
    { key: 'total', tone: 'neutral', label: '已支出＋待支出', value: board.total, note: '仅已核实付款单据，不代表公司全部经营支出' },
  ] as const
  return <div className={css.workbench}>
    <div className={css.expenditureMetrics}>
      {metrics.map(row => <div key={row.key} data-tone={row.tone} title={row.note}>
        <span>{row.label}（元）</span>
        <strong>{financeMoney(row.value)}</strong>
        <small>{row.note}</small>
      </div>)}
    </div>
    <section className={css.card} aria-label="支出分类与经营覆盖">
      <header><h2>{board.title}</h2><span>按付款申请归集 · 不等于银行现金流</span></header>
      {chart && <div className={css.chart}><ChartView spec={chart} /></div>}
      <p className={css.scope}>当前按付款申请归集；分次付款流水尚未完整提供，不等同于银行现金流。</p>
      <div className={css.expenditureCoverage}>
        <article data-tone="info"><header><strong>工资</strong><span>{financeMoney(board.salary.amount)} 元</span></header><small>{board.salary.note}</small></article>
        <article data-tone="neutral"><header><strong>社保／公积金</strong><span>— — —</span></header><small>公司承担金额、所属月份及缴费回执暂未提供</small></article>
        <article data-tone="neutral"><header><strong>项目请购与采购</strong></header><small>已关联采购订单的付款计入采购付款；请购、订单金额不直接计入支出</small></article>
        <article data-tone="neutral"><header><strong>出差／报销及其他费用</strong></header><small>已登记付款包含在支出中；缺少费用分类与报销凭证关联，暂不单列金额</small></article>
      </div>
      {board.exceptions.map(item => <p key={item} className={css.queueNotices} role="status">{item}</p>)}
    </section>
  </div>
}
