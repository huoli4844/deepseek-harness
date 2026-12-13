/** 财务中心底部预算分类：与项目预算成本图复用同一图表样式。 */
import { useState } from 'react'
import { ChartView } from '../../charts/ChartView.tsx'
import type { ChartSpec } from '../../charts/model.ts'
import type { FinanceBoard, FinanceState } from './model.ts'
import { financeBudgetCategories } from './category-viewmodel.ts'
import css from './finance-center.module.css'

const stateText: Readonly<Record<FinanceState, string>> = { loading: '正在加载', ready: '暂无预算分类记录',
  denied: '权限受限', failure: '读取失败，请刷新重试', missing: '部分项目预算分类数据不完整', unsupported: '口径待接入' }

/** 可勾选分类的累计预算曲线，按当前财务中心项目范围汇总。 */
export function FinanceBudgetCategories({ board }: { readonly board: FinanceBoard }) {
  const [hidden, setHidden] = useState<readonly string[]>([])
  const projectState = board.projectReadState
  const categories = projectState === 'ready' ? financeBudgetCategories(board.projects) : undefined
  const state = categories === undefined && projectState === 'ready' ? 'missing' : projectState
  const visible = categories?.filter(([name]) => !hidden.includes(name)) ?? []
  const spec: ChartSpec | undefined = visible.length ? { kind: 'combo', compact: true, lineSeries: ['预算'], title: '累计预算分类', unit: '元',
    data: { labels: visible.map(([name]) => name),
      series: [{ name: '预算', values: visible.map(([, amount]) => Number(amount) / 100) }] } } : undefined
  return <section className={css.card} data-project-chart="true">
    <header><h2>累计预算分类</h2></header>
    <p>按当前可查看项目的预算分类累计；点击图例可显示或隐藏曲线，单位：元</p>
    {categories?.length ? <>
      <fieldset className={css.categoryFilter}><legend>显示分类</legend>
        {categories.map(([name]) => <label key={name}><input type="checkbox" checked={!hidden.includes(name)}
          onChange={(event) => { const checked = event.currentTarget.checked
            setHidden(previous => checked ? previous.filter(key => key !== name) : [...previous, name])
          }} />{name}</label>)}
      </fieldset>
      {spec ? <div className={css.chart}><ChartView spec={spec} /></div>
        : <small className={css.categoryEmpty}>请勾选要显示的预算分类</small>}
    </> : <div className={css.state} role={state === 'failure' ? 'alert' : 'status'}>{stateText[state]}</div>}
  </section>
}
