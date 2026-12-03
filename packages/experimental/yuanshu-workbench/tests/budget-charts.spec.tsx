// @vitest-environment jsdom
/** 验证图表指针提示、分类名称与显示选择，不访问后台。 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it } from 'vitest'
import { BudgetCharts } from '../src/client/modules/business-modules/BudgetCharts.tsx'
import { budgetCategoryChartPoints } from '../src/client/modules/business-modules/budget-viewmodel.ts'
import { zh } from '../src/client/core/locales/locales.ts'

it('分类汇总去掉后台编码，指针提示随动并支持隐藏与恢复', async () => {
  const categories = new Map([['外购件 [c97b0163cd261e4e70]', 100n], ['外购件 [cafd709cf00bcbe304]', 120n]])
  const costs = [{ amount: 50n, category: 'labor', month: '2026-11', date: '2026-11-01' }]
  render(<BudgetCharts rows={[{ code: 'P', name: 'P', budget: { categories, amount: 220n, committed: null, forecast: null },
    cost: { amount: 50n, costs } }]} months={[['2026-11', 50n]]} chosen="2026-11" start="" end="" selectMonth={() => {}}
  t={(key: keyof typeof zh) => zh[key]} />)
  expect(screen.getByText('人工费 · 0.50')).toBeTruthy()
  const point = await screen.findByRole('img', { name: '外购件' })
  fireEvent.mouseMove(point, { clientX: 50, clientY: 45 })
  const tip = screen.getByRole('tooltip')
  expect(tip.textContent).toContain('2.20')
  const left = tip.style.left
  fireEvent.mouseMove(point, { clientX: 60, clientY: 45 })
  expect(tip.style.left).not.toBe(left)
  const checkbox = screen.getByRole('checkbox', { name: '外购件' })
  fireEvent.click(checkbox)
  await waitFor(() => { expect(screen.queryByRole('img', { name: '外购件' })).toBeNull() })
  fireEvent.click(checkbox)
  expect(await screen.findByRole('img', { name: '外购件' })).toBeTruthy()
})

it('超大预算仍保留精确提示且图表坐标有限', () => {
  const huge = 10n ** 400n
  const points = budgetCategoryChartPoints([['甲', huge], ['乙', huge / 2n]])
  expect(points.map(point => Number.isFinite(point.value))).toEqual([true, true])
  expect(points[0]?.display).toContain('100,000')
  expect(points[0]?.value).toBeGreaterThan(points[1]?.value ?? 0)
})
