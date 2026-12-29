/** 采购中心供应商图表投影：只按已读取的档案聚合，不依赖 React 或请求。 */
import type { SupplierRecord } from '../business-modules/supplier-model.ts'
import { supplierStats, type SupplierScoreFilter, type SupplierScoreKey,
  type SupplierScoreRangeKey } from '../business-modules/supplier-viewmodel.ts'
import type { SupplierInsightsRead } from './supplier-insights-source.ts'

/** 分类计数及评分五维曲线的稳定数据形状。 */
export interface SupplierInsightsModel {
  readonly state: 'loading' | 'ready' | 'denied' | 'failure' | 'incomplete'
  readonly total: number
  readonly shown: number
  readonly types: readonly string[]
  readonly categories: readonly { readonly name: string; readonly count: number }[]
  readonly ranges: readonly SupplierScoreRangeKey[]
  readonly scores: readonly { readonly key: SupplierScoreKey; readonly values: readonly number[] }[]
}

const ranges: readonly SupplierScoreRangeKey[] = ['below60', 'range60', 'range70', 'range80', 'range90', 'unrated']

function admission(value: string): string {
  const key = value.trim().toLowerCase()
  return key === 'approved' || key === 'pending' || key === 'rejected' ? key : 'other'
}

function scopedRows(rows: readonly SupplierRecord[], filter: SupplierScoreFilter): readonly SupplierRecord[] {
  return rows.filter(row => (filter.type === '' || row.supplierType === filter.type)
    && (filter.admission === '' || admission(row.admissionStatus) === filter.admission))
}

/** 评分区间用现有供应商统计口径，分类在筛选后按全量类别计数。 */
export function supplierInsights(read: SupplierInsightsRead | undefined,
  filter: SupplierScoreFilter): SupplierInsightsModel {
  const base = { total: 0, shown: 0, types: [], categories: [], ranges, scores: [] } as const
  if (read?.state !== 'ready') return { ...base, state: read?.state ?? 'loading' }
  const records = read.data
  const stats = supplierStats(records, records.length, false, filter)
  const scoped = scopedRows(records, filter)
  const categories = new Map<string, number>()
  for (const record of scoped) {
    const name = record.category.trim() || '未分类'
    categories.set(name, (categories.get(name) ?? 0) + 1)
  }
  const sorted = [...categories].map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const visibleCategories = sorted.length > 120 ? [...sorted.slice(0, 119), {
    name: `其他分类（${sorted.length - 119}类）`, count: sorted.slice(119).reduce((sum, row) => sum + row.count, 0),
  }] : sorted
  return { state: 'ready', total: records.length, shown: scoped.length, types: stats.typeOptions,
    categories: visibleCategories, ranges,
    scores: stats.scores.map(dimension => ({ key: dimension.key,
      values: ranges.map(range => dimension.ranges.find(item => item.key === range)?.count ?? 0) })) }
}
