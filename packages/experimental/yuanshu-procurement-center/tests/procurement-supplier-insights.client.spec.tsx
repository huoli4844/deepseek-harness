// @vitest-environment jsdom
/** 验证采购中心供应商分类与五维评分按同一筛选范围统计。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { supplierInsights } from '../src/client/modules/procurement-center/supplier-insights-viewmodel.ts'
import { supplierInsightRecords } from '../src/client/modules/procurement-center/supplier-insights-source.ts'
import { SupplierInsights } from '../src/client/modules/procurement-center/SupplierInsights.tsx'
import { emptyScoreFilter, type SupplierScoreFilter } from '../src/client/modules/business-modules/supplier-viewmodel.ts'

vi.mock('../src/client/charts/ChartView.tsx', () => ({ ChartView: ({ spec }: {
  spec: { title: string; kind: string; data: { labels: readonly string[]; series: readonly { name: string; values: readonly number[] }[] } }
}) => <div role="img" aria-label={spec.title} data-kind={spec.kind}
  data-labels={spec.data.labels.join('、')} data-series={spec.data.series.map(item => item.name).join('、')} /> }))
afterEach(cleanup)

const read = { state: 'ready', data: [
  { id: 1, name: '甲', supplier_type: 'material', category: '金属', admission_status: 'APPROVED',
    quality_rating: 95, delivery_rating: 85, price_rating: 75, service_rating: 65, total_score: 80 },
  { id: 2, name: '乙', supplier_type: 'service', category: '服务', admission_status: 'PENDING',
    quality_rating: 0, delivery_rating: 91, price_rating: 81, service_rating: 71, total_score: 76 },
  { id: 3, name: '丙', supplier_type: 'material', category: '', admission_status: 'approved',
    quality_rating: 55, price_rating: 60, service_rating: 90, total_score: 70 },
] } as const

it('分类保留未分类，评分以六个区间统计五条线，0 分归未评分', () => {
  const model = supplierInsights(supplierInsightRecords(read), emptyScoreFilter)
  expect(model.categories).toEqual(expect.arrayContaining([{ name: '金属', count: 1 }, { name: '服务', count: 1 },
    { name: '未分类', count: 1 }]))
  expect(model.scores).toHaveLength(5)
  expect(model.scores.find(item => item.key === 'quality')?.values).toEqual([1, 0, 0, 0, 1, 1])
  expect(model.scores.find(item => item.key === 'delivery')?.values).toEqual([0, 0, 0, 1, 1, 1])
  expect(model.ranges).toHaveLength(6)
  expect(supplierInsights(supplierInsightRecords({ state: 'ready', data: [{ name: '缺主键' }] }), emptyScoreFilter).state)
    .toBe('incomplete')
})

it('类型与准入状态同时筛选两张曲线，读取受限时不展示数值图', () => {
  function Test() {
    const [filter, setFilter] = useState<SupplierScoreFilter>(emptyScoreFilter)
    return <SupplierInsights model={supplierInsights(supplierInsightRecords(read), filter)} filter={filter} onFilter={setFilter} />
  }
  render(<Test />)
  expect(screen.getByRole('img', { name: '供应商分类分布' }).getAttribute('data-kind')).toBe('line')
  expect(screen.getByRole('img', { name: '供应商评分区间分布' }).getAttribute('data-series'))
    .toBe('质量评分、交付评分、价格评分、服务评分、综合评分')
  fireEvent.change(screen.getByRole('combobox', { name: '供应商类型筛选' }), { target: { value: 'material' } })
  fireEvent.change(screen.getByRole('combobox', { name: '准入状态筛选' }), { target: { value: 'approved' } })
  expect(screen.getByText('当前 2 家 / 共 3 家')).toBeTruthy()
  expect(screen.getByRole('img', { name: '供应商分类分布' }).getAttribute('data-labels')).toBe('未分类、金属')
  cleanup()
  render(<SupplierInsights model={supplierInsights(supplierInsightRecords({ state: 'denied' }), emptyScoreFilter)}
    filter={emptyScoreFilter} onFilter={() => {}} />)
  expect(screen.queryByRole('img')).toBeNull()
  expect(screen.getAllByText('当前账号无供应商档案读取权限')).toHaveLength(2)
})
