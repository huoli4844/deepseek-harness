/** 公司支出展示；只消费核对后的金额，工资等经营参考不重复累加。 */
import { ChartView } from '../../charts/ChartView.tsx'
import type { ChartSpec } from '../../charts/model.ts'
import type { ExpenditureBoard } from './expenditure-model.ts'
import { financeMoney } from './presentation.ts'
import css from './finance-center.module.css'

/** 支出与经营覆盖状态同屏，明确未形成付款事实的费用。 */
export function ExpenditurePanel({ board }: { readonly board: ExpenditureBoard }) {
  const chart: ChartSpec | undefined = board.categories.length ? { kind: 'bar', compact: true, stacked: false,
    title: '支出分类', unit: '元', data: { labels: board.categories.map(row => row.name), series: [
      { name: '已支出', values: board.categories.map(row => Number(row.paid) / 100) },
      { name: '待支出', values: board.categories.map(row => Number(row.pending) / 100) },
    ] } } : undefined
  return <section className={css.card} aria-label="公司支出分析"><header><h2>{board.title}</h2></header>
    <div className={css.expenditureMetrics}>{[
      { label: '已支出', value: board.paid.amount, note: board.paid.note },
      { label: '待支出', value: board.pending.amount, note: board.pending.note },
      { label: '已支出＋待支出', value: board.total, note: '仅已核实付款单据，不代表公司全部经营支出' },
    ].map(row => <div key={row.label} title={row.note}><span>{row.label}（元）</span>
      <strong>{financeMoney(row.value)}</strong><small>{row.note}</small></div>)}</div>
    {chart && <div className={css.chart}><ChartView spec={chart} /></div>}
    <p>当前按付款申请归集；分次付款流水尚未完整接入，不等同于银行现金流。</p>
    <div className={css.expenditureCoverage}>
      <article><strong>工资</strong><span>{financeMoney(board.salary.amount)} 元</span><small>{board.salary.note}</small></article>
      <article><strong>社保／公积金</strong><span>— — —</span><small>公司承担金额、所属月份及缴费回执待接入</small></article>
      <article><strong>项目请购与采购</strong><small>已关联采购订单的付款计入采购付款；请购、订单金额不直接计入支出</small></article>
      <article><strong>出差／报销及其他费用</strong><small>已登记付款包含在支出中；缺少费用分类与报销凭证关联，暂不单列金额</small></article>
    </div>{board.exceptions.map(item => <p key={item} role="status">{item}</p>)}
  </section>
}
