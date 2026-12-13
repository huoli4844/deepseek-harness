// @vitest-environment jsdom
/** CEO 财务指标在顶栏只占两行；缺少现金收支契约时保留明确空值。 */
import { afterEach, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { HeaderMetrics } from '../src/client/modules/header-metrics/HeaderMetrics.tsx'

const t = (key: string): string => key

afterEach(() => { cleanup() })

it('先显示项目财务，再显示岗位简报；现金流不伪造数值', () => {
  render(<HeaderMetrics live t={t} liveData={{
    finance: { projectCount: 2, activeProjects: 1, completedProjects: 1,
      budgetTotal: 1_500_000, contractAmount: 1_200_000, actualCost: 500_000,
      paidTotal: 250_000, grossMarginRate: 58.3 },
    kpis: [{ label: '待我决策', value: 6, position: '项目经理' }],
  }} />)
  const strip = screen.getByLabelText('header.metric.all')
  expect(strip.firstElementChild?.textContent).toContain('header.finance.activeProjects1')
  expect(screen.getByText('header.finance.budgetTotal').nextElementSibling?.textContent).toBe('¥150万')
  expect(screen.getByText('项目经理 · 待我决策')).toBeDefined()
  expect(screen.getByText('header.finance.netCashFlow').nextElementSibling?.textContent).toBe('— — —')
  expect(screen.getByTitle('header.finance.cashPending')).toBeDefined()
  expect(strip.querySelector('small')).toBeNull()
})
