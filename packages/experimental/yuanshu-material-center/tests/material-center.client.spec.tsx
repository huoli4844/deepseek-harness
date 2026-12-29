// @vitest-environment jsdom
/** 物资中心渲染验证菜单、单位分组、真实空态、受限、期间与分页，不依赖真实后台和画布。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({ ChartView: ({ spec }: { spec: { title: string } }) => <div role="img" aria-label={spec.title} /> }))(),
    (async () => ({
      RoleBusinessFlow: ({ role }: { readonly role: string }) => <div data-testid="role-business-flow">{role}</div>,
    }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
import { MaterialCenter } from '../src/client/modules/material-center/index.ts'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MaterialSnapshot } from '../src/client/modules/material-center/model.ts'
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = (key, params) =>
  Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), strings[key] ?? key)
const access = async () => ({ state: 'ready' as const, userId: 7, permissions: [] })
const snapshot: MaterialSnapshot = {
  materials: { state: 'ready', rows: Array.from({ length: 23 }, (_, i) => ({ id: i + 1, code: `MAT-${String(i + 1).padStart(2, '0')}`,
    name: `物料${i + 1}`, status: 1, unit: '件', material_type: 'assembly', critical_level: 'normal',
    category_code: 'A', safety_stock: 5, created_at: '2026-12-01T00:00:00Z' })) },
  'material-categories': { state: 'ready', rows: [{ id: 1, code: 'A', name: '结构件' }] },
  inventory: { state: 'denied' }, arrivals: { state: 'ready', rows: [{ id: 1, material_id: 1, arrived_date: '2026-12-01', arrived_qty: 10 }] },
  'stock-checks': { state: 'ready', rows: [] },
}
afterEach(cleanup)
it('物资工作台菜单名称提供中文', () => {
  expect(zh['materialCenter.nav']).toBe('物资工作台')
})
it('按真实数据显示单位和分类，受限与暂未提供不显示零；期间切换且重新进入页面会自动加载', async () => {
  const source = vi.fn(async () => snapshot)
  const view = render(<MaterialCenter t={t} source={source} access={access} />)
  fireEvent.click(screen.getByRole('tab', { name: '库存分析' }))
  await screen.findByRole('img', { name: '到货业务趋势' })
  expect(screen.getAllByText('权限受限').length).toBeGreaterThan(0)
  expect(screen.getAllByText('暂未提供')).toHaveLength(3)
  expect(screen.getByText('出库与领用数据暂未提供，当前无法统计。')).toBeTruthy()
  expect(screen.queryByText(/待核实|采购申请不能作为领料出库/)).toBeNull()
  expect(screen.getByRole('button', { name: /结构件\s*23/u })).toBeTruthy()
  expect(screen.getByText('10')).toBeTruthy()
  expect(screen.getByRole('combobox', { name: '到货趋势期间' })).toHaveProperty('value', 'six-months')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'year' } })
  expect(screen.getByRole('combobox')).toHaveProperty('value', 'year')
  expect(screen.queryByRole('heading', { name: '物资工作台' })).toBeNull()
  expect(screen.queryByRole('button', { name: '刷新' })).toBeNull()
  view.unmount()
  render(<MaterialCenter t={t} source={source} access={access} />)
  await waitFor(() => { expect(source).toHaveBeenCalledTimes(2) })
})
it('档案下钻支持排序后分页，显示业务中文和结果总数', async () => {
  render(<MaterialCenter t={t} source={async () => snapshot} access={access} />)
  fireEvent.click(screen.getByRole('tab', { name: '库存分析' }))
  const button = await screen.findByRole('button', { name: /物料档案数/u })
  await waitFor(() => { expect(button.hasAttribute('disabled')).toBe(false) })
  fireEvent.click(button)
  const dialog = within(await screen.findByRole('dialog', { name: '物料档案数' }))
  expect(dialog.getByText('当前结果总数')).toBeTruthy()
  expect(dialog.getByText('23')).toBeTruthy()
  expect(dialog.getAllByText('有效')).toHaveLength(20)
  fireEvent.click(dialog.getByRole('button', { name: '编码／记录标识' }))
  expect(dialog.getByText('MAT-01')).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: '转到第 2 页' }))
  expect(dialog.getByText('MAT-23')).toBeTruthy()
  expect(dialog.getAllByText('有效')).toHaveLength(3)
})
it('库存分析关注项显示逾期盘点单，来源失败不填零也不冒充真实数量', async () => {
  const overdue: MaterialSnapshot = { ...snapshot, 'stock-checks': { state: 'ready', rows: [
    { id: 31, status: 'pending', planned_date: '2000-01-01' },
    { id: 32, status: 'completed', planned_date: '2000-01-01' },
  ] } }
  const view = render(<MaterialCenter t={t} source={async () => overdue} access={access} />)
  fireEvent.click(screen.getByRole('tab', { name: '库存分析' }))
  const heading = await screen.findByRole('heading', { name: '逾期盘点单' })
  expect(heading.parentElement?.parentElement?.querySelector('strong')?.textContent).toBe('1')
  expect(screen.getByRole('button', { name: '逾期盘点单 · 在台账核对' }).hasAttribute('disabled')).toBe(false)
  view.unmount()
  render(<MaterialCenter t={t} source={async () => ({ ...snapshot, 'stock-checks': { state: 'failure' } })} access={access} />)
  fireEvent.click(screen.getByRole('tab', { name: '库存分析' }))
  const failed = await screen.findByRole('heading', { name: '逾期盘点单' })
  const failedRow = failed.parentElement?.parentElement
  expect(failedRow?.querySelector('strong')?.textContent).toBe('— — —')
  expect(failedRow?.textContent).toContain('读取失败')
})
it('物资工作台提供业务流程视图并加载对应岗位图谱', async () => {
  render(<MaterialCenter t={t} source={async () => snapshot} access={access} />)
  fireEvent.click(screen.getByRole('tab', { name: '业务流程' }))
  expect((await screen.findByTestId('role-business-flow')).textContent).toBe('materials')
})
it('库存分析关注项可在对应台账中筛选核对，并支持清除筛选', async () => {
  const withRisk: MaterialSnapshot = {
    ...snapshot,
    materials: { state: 'ready', rows: [
      { id: 1, code: 'MAT-01', name: '物料1', unit: '件', status: 1 },
      { id: 2, code: 'MAT-02', name: '物料2', unit: '件', status: 1 },
    ] },
    'material-categories': { state: 'ready', rows: [] },
    inventory: { state: 'ready', rows: [
      { id: 11, material_id: 1, material_name: '物料1', warehouse: '一仓', quantity: -1, unit: '件' },
      { id: 12, material_id: 2, material_name: '物料2', warehouse: '一仓', quantity: 3, unit: '件' },
    ] },
    arrivals: { state: 'ready', rows: [] },
    'stock-checks': { state: 'ready', rows: [] },
  }
  render(<MaterialCenter t={t} source={async () => withRisk} access={access} />)
  fireEvent.click(screen.getByRole('tab', { name: '库存分析' }))
  fireEvent.click(await screen.findByRole('button', { name: '负库存台账 · 在台账核对' }))
  const topTabs = screen.getByRole('tablist', { name: '物资工作台信息范围' })
  expect(within(topTabs).getByRole('tab', { name: '库存台账' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByText('当前查看：负库存台账 · 1 条')).toBeTruthy()
  expect(screen.getByRole('button', { name: /^物料1/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^物料2/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '清除筛选' }))
  expect(screen.getByRole('button', { name: /^物料2/ })).toBeTruthy()
})

it('我的工作台只展示个人物资待办，库存分析独立承载综合统计与图表，不再重复控件', async () => {
  render(<MaterialCenter t={t} source={async () => snapshot} access={access} />)
  expect(await screen.findByRole('heading', { name: '我的物资待办' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /物料档案数/u })).toBeNull()
  expect(screen.queryByRole('combobox', { name: '到货趋势期间' })).toBeNull()
  expect(screen.queryByRole('heading', { name: '到货业务趋势' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '库存分析' }))
  expect(await screen.findByRole('img', { name: '到货业务趋势' })).toBeTruthy()
  expect(screen.getByRole('button', { name: /物料档案数/u })).toBeTruthy()
  expect(screen.getByRole('combobox', { name: '到货趋势期间' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: '我的物资待办' })).toBeNull()
})
it('库存台账与物料档案页签分页展示、可搜索，受限来源不冒充空集合', async () => {
  render(<MaterialCenter t={t} source={async () => snapshot} access={access} />)
  fireEvent.click(screen.getByRole('tab', { name: '库存台账' }))
  await waitFor(() => { expect(screen.getByRole('alert').textContent).toContain('当前账号没有该业务数据的读取权限') })
  fireEvent.click(screen.getByRole('tab', { name: '物料档案' }))
  expect(screen.getAllByRole('button', { name: /物料\d+/u })).toHaveLength(10)
  const pager = screen.getByRole('navigation', { name: '物料档案分页' })
  expect(within(pager).getByRole('button', { name: '上一页' }).hasAttribute('disabled')).toBe(true)
  fireEvent.click(within(pager).getByRole('button', { name: '2' }))
  expect(within(pager).getByText(/第 2 \/ 3 页/)).toBeTruthy()
  expect(screen.getAllByRole('button', { name: /物料\d+/u })).toHaveLength(10)
  fireEvent.click(within(pager).getByRole('button', { name: '下一页' }))
  expect(within(pager).getByText(/第 3 \/ 3 页/)).toBeTruthy()
  expect(screen.getAllByRole('button', { name: /物料\d+/u })).toHaveLength(3)
  fireEvent.change(within(pager).getByLabelText('跳转页码'), { target: { value: '1' } })
  fireEvent.click(within(pager).getByRole('button', { name: '跳转' }))
  expect(within(pager).getByText(/第 1 \/ 3 页/)).toBeTruthy()
  fireEvent.change(screen.getByLabelText('搜索物料档案'), { target: { value: '物料23' } })
  expect(screen.getAllByRole('button', { name: /物料23/u })).toHaveLength(1)
})
