// @vitest-environment jsdom
/** 验证财务中心的项目合同查询从同源代理加载并渲染真实字段。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { LocaleKeysOf } from '@deepseek-ai/dsh-client-ui-slots/client'
import { FinanceContractLedger } from '../src/client/modules/finance-center/FinanceContractLedger.tsx'
import { zh } from '../src/client/core/locales/locales.ts'

// 键域与 TranslateNS<'yuanshu.workbench'> 对齐：命名空间键加上框架 common 词汇。
const t = (key: LocaleKeysOf<'yuanshu.workbench'>, values?: Readonly<Record<string, unknown>>) => Object.entries(values ?? {}).reduce(
  (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
  zh[key as keyof typeof zh],
)

const contract = {
  id: 1, code: 'C-A', contract_type: 'purchase', counterparty_name: '甲公司', project_code: 'P-10',
  project_name: '项目甲', signed_date: '2024-01-02', effective_date: '2024-01-05', expiry_date: null,
  total_amount: 100.5, tax_amount: 10, owed_amount: 20, warranty_amount: 5, status: 'active',
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

it('初次打开不查询，点击搜索后显示项目卡片，再切换列表和筛选', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  const paths: URL[] = []
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async (input) => {
    if (typeof input !== 'string') throw new Error('预期使用同源代理字符串')
    const path = new URL(input, 'https://workbench.test')
    paths.push(path)
    return Response.json({ data: { items: [contract],
      projects: [{ project: { code: 'P-10', name: '项目甲', contract_amount: 200, budget_amount: 100 },
        contracts: [contract], finance: { actual_cost: 80, gross_margin: 120, gross_margin_rate: 60 } }],
      finance: { gross_margin: 120, gross_margin_rate: 60 }, total: 1, archive_total: 1, page_size: 20 } })
  }))
  render(<FinanceContractLedger t={t} />)

  const filters = screen.getByRole('region', { name: '合同筛选' })
  expect(within(filters).getByRole('heading', { name: '项目合同查询' })).toBeDefined()
  expect(paths).toHaveLength(0)
  expect(screen.getByText('点击查询后显示项目合同。')).toBeDefined()
  expect(screen.queryByRole('article', { name: '项目甲' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '搜索' }))
  const project = await screen.findByRole('article', { name: '项目甲' })
  expect(screen.getByRole('button', { name: '卡片显示' }).getAttribute('aria-pressed')).toBe('true')
  expect(within(project).getByText('¥200.00')).toBeDefined()
  expect(paths.some(path => path.searchParams.get('view') === 'cards')).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: '列表显示' }))
  await screen.findByText('C-A')
  expect(screen.getByText('采购合同')).toBeDefined()
  expect(screen.getByText('项目甲')).toBeDefined()
  expect(screen.getAllByText('¥100.50').length).toBeGreaterThan(0)
  expect(screen.getAllByText('执行中').length).toBeGreaterThan(0)
  expect(screen.getByText('第 1 页，共 1 页')).toBeDefined()
  expect(paths[0]?.pathname).toBe('/yuanshu-workbench/contracts')
  expect(paths[0]?.searchParams.get('page_size')).toBe('20')
  fireEvent.change(screen.getByRole('textbox', { name: '关键字' }), { target: { value: '项目甲' } })
  fireEvent.submit(screen.getByRole('form', { name: '合同筛选' }))
  await screen.findByText('C-A')
  expect(paths.some(path => path.searchParams.get('keyword') === '项目甲')).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: '卡片显示' }))
  await screen.findByRole('article', { name: '项目甲' })
  expect(screen.getByRole('textbox', { name: '关键字' })).toHaveProperty('value', '项目甲')
})
