// @vitest-environment jsdom
/** 核对经营页在权限数据缺失时的可见指标与查询入口。 */
import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { BusinessAnalysisView } from '../src/client/modules/business-analysis/BusinessAnalysisView.tsx'
import { PORTFOLIO_METRICS } from '../src/client/modules/business-analysis/model.ts'
import { portfolioValue } from '../src/client/modules/business-analysis/viewmodel.ts'

it('项目成本超预算时显示复核提示，签约数据缺失时保留空态', () => {
  const snapshot = { projectCount: 2, actualCost: 120, budgetTotal: 100 }
  const entries = PORTFOLIO_METRICS.map(key => [key, portfolioValue(snapshot, key)])
  const values = Object.fromEntries(entries) as Record<typeof PORTFOLIO_METRICS[number], string>
  const { container } = render(<BusinessAnalysisView t={(key: string) => key} values={values} snapshot={snapshot}
    operating={undefined} history={{}} loading={false} unavailable={false}
    onRefresh={() => {}} openDomain={() => {}} onProjects={() => {}} />)
  expect(container.textContent).toContain('120.0%')
  expect(container.textContent).toContain('businessAnalysis.budgetAction')
  expect(container.textContent).toContain('businessAnalysis.trendMissing')
  expect(container.textContent).toContain('businessAnalysis.annual')
})

it('年度成本折线在页面内按选择的年份重绘', async () => {
  const { AnnualTrends } = await import('../src/client/modules/business-analysis/AnnualTrends.tsx')
  const { fireEvent, within } = await import('@testing-library/react')
  const { container } = render(<AnnualTrends t={(key: string) => key}
    history={{ costs: { months: { '2022-05': 70, '2024-05': 110 }, excluded: 1 } }} />)
  const controls = within(container).getAllByRole('combobox')
  fireEvent.change(controls[0], { target: { value: '2024' } })
  fireEvent.change(controls[1], { target: { value: '2022' } })
  expect(container.querySelector('svg')?.textContent).toContain('2024-5 · 110')
  expect(container.querySelector('svg')?.textContent).toContain('2022-5 · 70')
  expect(container.textContent).toContain('+40')
})
