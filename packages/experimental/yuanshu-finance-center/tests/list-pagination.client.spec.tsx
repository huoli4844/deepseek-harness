// @vitest-environment jsdom
/** 列表分页渲染验证：每页最多十条，筛选/搜索回到第一页，翻页切换当前页对象。 */
import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { LIST_PAGE_SIZE, ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { FinanceLedgerView } from '../src/client/modules/finance-center/FinanceLedgerView.tsx'
import { FinanceProjectsView } from '../src/client/modules/finance-center/FinanceProjectsView.tsx'
import { FinanceWorkbench } from '../src/client/modules/finance-center/FinanceWorkbench.tsx'
import type { FinanceLedger } from '../src/client/modules/finance-center/finance-ledger-model.ts'
import type { FinanceProjectsBoard } from '../src/client/modules/finance-center/finance-projects-model.ts'
import type { FinanceQueue, FinanceWorkItem } from '../src/client/modules/finance-center/finance-queue-model.ts'
import { financePageNumbers } from '../src/client/modules/finance-center/finance-pagination-viewmodel.ts'

afterEach(cleanup)

const field = [{ label: '编号', value: 'X' }]
const evidence = [{ key: 'e', title: '证据', description: '说明' }]

function ledger(): FinanceLedger {
  const items = Array.from({ length: 25 }, (_, index) => ({
    id: `contract-${index + 1}`, kind: 'contract' as const, title: `合同 ${index + 1}`,
    status: '草稿', statusTone: 'neutral' as const, summary: '摘要', meta: '元信息',
    fields: field, evidence, assistantContext: '上下文', assistantPrompts: ['提示'],
  }))
  return { items, counts: { all: 25, contract: 25, invoice: 0, request: 0 } }
}

function projects(): FinanceProjectsBoard {
  const items = Array.from({ length: 25 }, (_, index) => ({
    id: `project-${index + 1}`, filter: 'healthy' as const, title: `项目 ${index + 1}`,
    status: '预算正常', statusTone: 'ok' as const, summary: '摘要', meta: '元信息',
    fields: field, evidence, nextStep: '下一步', assistantContext: '上下文', assistantPrompts: ['提示'],
  }))
  return { items, counts: { all: 25, over: 0, incomplete: 0, healthy: 25 } }
}

function queue(): FinanceQueue {
  const items: FinanceWorkItem[] = Array.from({ length: 25 }, (_, index) => ({
    id: `item-${index + 1}`, kind: 'payment-pending' as const, filter: 'payments' as const, group: 'today' as const,
    title: `付款单 ${index + 1}`, status: '待审批', statusTone: 'warn' as const, summary: '摘要', meta: '元信息',
    tags: ['待审批'], fields: field, steps: [], evidence, nextStep: '下一步',
    assistantContext: '上下文', assistantPrompts: ['提示'],
  }))
  return {
    items, groups: [{ key: 'today', label: '今日', items }], kpis: [],
    counts: { all: 25, payments: 25, invoices: 0, projects: 0, payroll: 0 }, notices: [],
  }
}

it('分页工具把页码收拢到有效范围', () => {
  expect(LIST_PAGE_SIZE).toBe(10)
  expect(pageWindow(45, 3)).toEqual({ page: 3, pageCount: 5, start: 20, end: 30 })
  expect(pageWindow(25, 9).page).toBe(3)
  expect(pageWindow(0, 1)).toEqual({ page: 1, pageCount: 1, start: 0, end: 10 })
})

it('分页控件只显示每页上限并支持翻页与跳转', () => {
  let current = 1
  const view = render(<ListPagination page={1} pageCount={3} onPage={(next) => { current = next }} />)
  expect(screen.getByText('第 1 / 3 页 · 每页最多 10 条')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  expect(current).toBe(2)
  view.rerender(<ListPagination page={2} pageCount={3} onPage={(next) => { current = next }} />)
  fireEvent.change(screen.getByLabelText('跳转页码'), { target: { value: '3' } })
  fireEvent.click(screen.getByRole('button', { name: '跳转' }))
  expect(current).toBe(3)
})

it('财务列表分页每十页一组显示可点击页码，并支持点击页码与输入跳转', () => {
  expect(financePageNumbers(1, 25)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  expect(financePageNumbers(10, 25)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  expect(financePageNumbers(11, 25)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
  expect(financePageNumbers(21, 25)).toEqual([21, 22, 23, 24, 25])
  render(<FinanceLedgerView ledger={ledger()} loading={false} />)
  fireEvent.click(screen.getByRole('button', { name: '第 2 页' }))
  expect(screen.getByText('第 2 / 3 页 · 每页最多 10 条')).toBeTruthy()
  expect(screen.getByRole('button', { name: /^合同 11/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^合同 1 / })).toBeNull()
  fireEvent.change(screen.getByLabelText('跳转页码'), { target: { value: '3' } })
  fireEvent.click(screen.getByRole('button', { name: '跳转' }))
  expect(screen.getByText('第 3 / 3 页 · 每页最多 10 条')).toBeTruthy()
  expect(screen.getAllByRole('button', { name: /^合同 \d/ })).toHaveLength(5)
})

it('单据台账每页最多显示十条，搜索后回到第一页', () => {
  render(<FinanceLedgerView ledger={ledger()} loading={false} />)
  expect(screen.getAllByRole('button', { name: /^合同 \d/ })).toHaveLength(10)
  expect(screen.getByText('第 1 / 3 页 · 每页最多 10 条')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  expect(screen.getAllByRole('button', { name: /^合同 \d/ })).toHaveLength(10)
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  expect(screen.getAllByRole('button', { name: /^合同 \d/ })).toHaveLength(5)
  fireEvent.change(screen.getByLabelText('搜索单据'), { target: { value: '合同 25' } })
  expect(screen.getByRole('button', { name: /^合同 25/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: '下一页' })).toBeNull()
})

it('项目预算与成本每页最多显示十条，切换筛选后回到第一页', () => {
  render(<FinanceProjectsView board={projects()} loading={false} />)
  expect(screen.getAllByRole('button', { name: /^项目 \d+/ })).toHaveLength(10)
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  expect(screen.getAllByRole('button', { name: /^项目 \d+/ })).toHaveLength(10)
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  expect(screen.getAllByRole('button', { name: /^项目 \d+/ })).toHaveLength(5)
  fireEvent.click(screen.getByRole('button', { name: /预算正常 \(25\)/ }))
  expect(screen.getAllByRole('button', { name: /^项目 \d+/ })).toHaveLength(10)
})

it('待办队列每页最多显示十条且分组总数保持全量', () => {
  render(<FinanceWorkbench queue={queue()} loading={false} />)
  expect(screen.getAllByRole('button', { name: /^付款单 \d+/ })).toHaveLength(10)
  expect(screen.getByRole('heading', { name: '今日 · 25' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  expect(screen.getAllByRole('button', { name: /^付款单 \d+/ })).toHaveLength(10)
  fireEvent.click(screen.getByRole('button', { name: '下一页' }))
  expect(screen.getAllByRole('button', { name: /^付款单 \d+/ })).toHaveLength(5)
  expect(screen.getByRole('heading', { name: '今日 · 25' })).toBeTruthy()
})
