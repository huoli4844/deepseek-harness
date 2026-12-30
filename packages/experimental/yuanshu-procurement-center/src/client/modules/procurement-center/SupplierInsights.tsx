/** 采购中心供应商分类及评分曲线：统一使用共享 ECharts 容器。 */
import { ChartView } from '../../charts/ChartView.tsx'
import type { ChartSpec } from '../../charts/ChartView.tsx'
import type { SupplierScoreFilter, SupplierScoreKey, SupplierScoreRangeKey } from '../business-modules/supplier-viewmodel.ts'
import type { ProcurementDictionaries } from './dashboard-model.ts'
import type { SupplierInsightsModel } from './supplier-insights-viewmodel.ts'
import { admissionStatusLabel, supplierTypeLabel } from './supplier-labels.ts'
import css from './supplier-insights.module.css'

const rangeLabels: Readonly<Record<SupplierScoreRangeKey, string>> = {
  below60: '低于 60 分', range60: '60–69 分', range70: '70–79 分',
  range80: '80–89 分', range90: '90 分及以上', unrated: '未评分',
}
const scoreLabels: Readonly<Record<SupplierScoreKey, string>> = {
  quality: '质量评分', delivery: '交付评分', price: '价格评分', service: '服务评分', total: '综合评分',
}
const stateLabels: Readonly<Record<Exclude<SupplierInsightsModel['state'], 'ready'>, string>> = {
  loading: '正在加载供应商档案', denied: '当前账号无供应商档案读取权限',
  failure: '供应商档案读取失败，请刷新重试', incomplete: '供应商档案字段不完整，无法统计',
}

/** 类型和准入筛选同时更新分类与五维评分曲线，图例控制单条线显隐。 */
export function SupplierInsights({ model, filter, onFilter, dictionaries }: {
  readonly model: SupplierInsightsModel
  readonly filter: SupplierScoreFilter
  readonly onFilter: (filter: SupplierScoreFilter) => void
  readonly dictionaries?: ProcurementDictionaries | undefined
}) {
  const categorySpec: ChartSpec | undefined = model.state === 'ready' && model.categories.length > 0
    ? { kind: 'line', title: '供应商分类分布', unit: '家', data: {
      labels: model.categories.map(item => item.name),
      series: [{ name: '供应商数量', values: model.categories.map(item => item.count) }],
    } } : undefined
  const scoreSpec: ChartSpec | undefined = model.state === 'ready' && model.shown > 0
    ? { kind: 'line', title: '供应商评分区间分布', unit: '家', data: {
      labels: model.ranges.map(range => rangeLabels[range]),
      series: model.scores.map(item => ({ name: scoreLabels[item.key], values: [...item.values] })),
    } } : undefined
  const status = model.state === 'ready' ? model.total === 0 ? '暂无供应商档案' : '当前筛选没有符合条件的供应商'
    : stateLabels[model.state]
  return <section className={css.section} aria-label="供应商分析">
    <div className={css.filters}>
      <label>供应商类型 <select aria-label="供应商类型筛选" value={filter.type}
        onChange={(event) => { onFilter({ ...filter, type: event.currentTarget.value }) }}>
        <option value="">全部类型</option>
        {model.types.map(type => <option value={type} key={type}>{supplierTypeLabel(type, dictionaries)}</option>)}
      </select></label>
      <label>准入状态 <select aria-label="准入状态筛选" value={filter.admission}
        onChange={(event) => { onFilter({ ...filter, admission: event.currentTarget.value }) }}>
        <option value="">全部状态</option><option value="approved">{admissionStatusLabel('approved', dictionaries)}</option>
        <option value="pending">{admissionStatusLabel('pending', dictionaries)}</option>
        <option value="rejected">{admissionStatusLabel('rejected', dictionaries)}</option>
        <option value="other">其他状态</option>
      </select></label>
      {model.state === 'ready' && <span>当前 {model.shown} 家 / 共 {model.total} 家</span>}
    </div>
    <div className={css.grid}>
      <section className={css.card}><h2>供应商分类分布</h2><p>按供应商档案分类统计家数</p>
        {categorySpec ? <div className={css.chart}><ChartView spec={categorySpec} /></div>
          : <div className={css.empty} role="status">{status}</div>}
      </section>
      <section className={css.card}><h2>供应商评分区间分布</h2>
        <p>各评分区间的供应商家数；点击图例可单独显示或隐藏评分曲线</p>
        {scoreSpec ? <div className={css.chart}><ChartView spec={scoreSpec} /></div>
          : <div className={css.empty} role="status">{status}</div>}
      </section>
    </div>
  </section>
}
