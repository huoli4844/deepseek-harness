// @vitest-environment jsdom
/** 物资个人工作台与写操作验证：个人归属过滤、权限提示、二次确认、提交回执与失败保留输入。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({ ChartView: () => null }))(),
    (async () => ({ RoleBusinessFlow: () => null }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
import { MaterialCenter } from '../src/client/modules/material-center/index.ts'
import type { MaterialSnapshot } from '../src/client/modules/material-center/model.ts'
import { personalMaterialWorkbench } from '../src/client/modules/material-center/material-personal.ts'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = (key, params) =>
  Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), strings[key] ?? key)
const RECEIVE = 'shaoshi.business.procurement.deliveries:update'
const COMPLETE = 'shaoshi.business.quality.stock-checks:update'
const access: PersonalAccess = { state: 'ready', userId: 7, permissions: [RECEIVE, COMPLETE] }
const snapshot: MaterialSnapshot = {
  materials: { state: 'ready', rows: [{ id: 1, code: 'MAT-1', name: '物料甲', unit: '件', status: 1 }] },
  'material-categories': { state: 'ready', rows: [] },
  inventory: { state: 'ready', rows: [{ id: 11, material_id: 1, material_name: '物料甲', warehouse: '一仓', quantity: 5, unit: '件', batch_no: 'B1' }] },
  arrivals: { state: 'ready', rows: [
    { id: 21, material_id: 1, material_name: '物料甲', arrived_qty: 10, arrived_date: '2026-12-10', received_by: 7, received_at: '' },
    { id: 22, material_id: 1, material_name: '他人到货', arrived_qty: 3, arrived_date: '2026-12-10', received_by: 8, received_at: '' },
    { id: 23, material_id: 1, material_name: '已收货', arrived_qty: 4, arrived_date: '2026-12-01', received_by: 7, received_at: '2026-12-01T02:00:00Z' },
  ] },
  'stock-checks': { state: 'ready', rows: [
    { id: 31, code: 'PD-1', warehouse: '一仓', planned_date: '2026-12-18', status: 'in_progress', check_leader_id: 7 },
    { id: 32, code: 'PD-OTHER', warehouse: '二仓', planned_date: '2026-12-18', status: 'in_progress', checker_ids: [8] },
    { id: 33, code: 'PD-DONE', warehouse: '一仓', planned_date: '2026-12-01', actual_date: '2026-12-01', status: 'completed', check_leader_id: 7 },
  ] },
}
afterEach(cleanup)
it('默认工作台只展示当前员工待收货与待盘点，未归属记录和仓库风险不计入个人待办', async () => {
  render(<MaterialCenter t={t} source={async () => snapshot} access={async () => access} />)
  expect(await screen.findByRole('heading', { name: '我的物资待办' })).toBeTruthy()
  expect(screen.getByRole('button', { name: /我的待处理/ }).textContent).toContain('2 项')
  expect(screen.getByRole('button', { name: /^待我收货/ }).textContent).toContain('1 项')
  expect(screen.getByRole('button', { name: /^待我盘点/ }).textContent).toContain('1 项')
  expect(screen.getAllByText(/PD-1/).length).toBeGreaterThan(0)
  expect(screen.getAllByText(/到货 #21/).length).toBeGreaterThan(0)
  expect(screen.queryByText(/PD-OTHER/)).toBeNull()
  expect(screen.queryByText('他人到货')).toBeNull()
  expect(screen.queryByText('已收货')).toBeNull()
  expect(screen.getByText(/仓库公共风险.*不属于个人待办/)).toBeTruthy()
})
it('确认收货经二次确认后提交真实写接口并重新读取数据，失败时保留弹窗与输入', async () => {
  const source = vi.fn(async () => snapshot)
  const write = vi.fn()
    .mockRejectedValueOnce(new Error('收货数量超出到货数量'))
    .mockResolvedValueOnce(undefined)
  render(<MaterialCenter t={t} source={source} access={async () => access} write={write} />)
  fireEvent.click(await screen.findByRole('button', { name: '确认收货' }))
  const dialog = within(await screen.findByRole('dialog', { name: /确认收货/ }))
  fireEvent.change(dialog.getByLabelText(/收货数量/), { target: { value: '9' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  expect(dialog.getByText('9')).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: '确认收货' }))
  expect(await dialog.findByRole('alert')).toBeTruthy()
  expect(dialog.getByRole('alert').textContent).toContain('收货数量超出到货数量')
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/arrivals/21/receive', 'POST', { received_qty: 9 })
  fireEvent.click(dialog.getByRole('button', { name: '返回修改' }))
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认收货' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  await waitFor(() => { expect(source).toHaveBeenCalledTimes(2) })
  fireEvent.click(dialog.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
})
it('权限不足时不提供写按钮并给出原因；盘点完成后不重复提供入口', async () => {
  const denied: PersonalAccess = { state: 'ready', userId: 7, permissions: [] }
  const view = render(<MaterialCenter t={t} source={async () => snapshot} access={async () => denied} />)
  expect(await screen.findByText('当前账号未授予到货收货操作权限。')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '确认收货' })).toBeNull()
  view.unmount()
  render(<MaterialCenter t={t} source={async () => snapshot} access={async () => access} />)
  fireEvent.click(await screen.findByRole('button', { name: /^PD-1/ }))
  fireEvent.click(await screen.findByRole('button', { name: '完成盘点' }))
  const dialog = within(await screen.findByRole('dialog', { name: /完成盘点/ }))
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  expect(dialog.getByText('仅记录盘点结果')).toBeTruthy()
})
it('到货与验收、盘点与差异台账展示写操作，物料档案与库存台账保持只读', async () => {
  const write = vi.fn(async () => undefined)
  render(<MaterialCenter t={t} source={async () => snapshot} access={async () => access} write={write} />)
  fireEvent.click(await screen.findByRole('tab', { name: '到货与验收' }))
  fireEvent.click(await screen.findByRole('button', { name: /^到货 #21/ }))
  expect(screen.getByRole('button', { name: '确认收货' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '确认收货 · 到货 #21 · 物料甲' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '盘点与差异' }))
  fireEvent.click(await screen.findByRole('button', { name: /^PD-1/ }))
  expect(screen.getByRole('button', { name: '完成盘点' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '库存台账' }))
  fireEvent.click(await screen.findByRole('button', { name: /^物料甲/ }))
  expect(screen.queryByRole('button', { name: /收货|盘点/ })).toBeNull()
})
it('到货与验收含到货记录与评审结算子页签，评审结算以业务语言说明暂未开放且不放写按钮', async () => {
  render(<MaterialCenter t={t} source={async () => snapshot} access={async () => access} />)
  fireEvent.click(await screen.findByRole('tab', { name: '到货与验收' }))
  expect(screen.getByRole('tab', { name: '到货记录' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '评审与结算' }))
  expect(screen.getByText('到货评审与结算付款暂未开放线上办理')).toBeTruthy()
  expect(screen.getByText(/不展示评审或结算记录/)).toBeTruthy()
  expect(screen.queryByText(/GenericJsonRequest|B 类|字段待确认/)).toBeNull()
  expect(screen.queryByRole('button', { name: '确认收货' })).toBeNull()
})
it('盘点与差异含盘点单与差异明细子页签，差异明细仅展示实际返回的盘点差异汇总', async () => {
  const withDiff: MaterialSnapshot = { ...snapshot, 'stock-checks': { state: 'ready', rows: [
    { id: 31, code: 'PD-1', warehouse: '一仓', planned_date: '2026-12-18', status: 'in_progress', check_leader_id: 7,
      total_items: 18, matched_items: 16, diff_items: 2, diff_rate: '11%' },
    { id: 32, code: 'PD-2', warehouse: '二仓', planned_date: '2026-12-26', status: 'pending', check_leader_id: 7 },
  ] } }
  render(<MaterialCenter t={t} source={async () => withDiff} access={async () => access} />)
  fireEvent.click(await screen.findByRole('tab', { name: '盘点与差异' }))
  expect(screen.getByRole('tab', { name: '盘点单' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '差异明细' }))
  expect(screen.getByText('逐项物料差异暂未开放')).toBeTruthy()
  expect(screen.getByText(/后续可查看的明细信息：盘点单标识/)).toBeTruthy()
  expect(screen.getByText('PD-1')).toBeTruthy()
  expect(screen.getByText('11%')).toBeTruthy()
  expect(screen.queryByText('PD-2')).toBeNull()
  expect(screen.queryByText(/C 类|缺少盘点明细只读接口/)).toBeNull()
  expect(screen.queryByRole('button', { name: '完成盘点' })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: '盘点单' }))
  fireEvent.click(await screen.findByRole('button', { name: /^PD-1/ }))
  expect(screen.getByRole('button', { name: '完成盘点' })).toBeTruthy()
})
it('个人待办与台账详情把当前对象字段带入物资助手提问', async () => {
  const ask = vi.fn()
  render(<MaterialCenter t={t} source={async () => snapshot} access={async () => access} onAskAssistant={ask} />)
  fireEvent.click(await screen.findByRole('button', { name: /^到货 #21/ }))
  expect(screen.getByText('更多信息与帮助')).toBeTruthy()
  fireEvent.click(await screen.findByRole('button', { name: '汇总我这项到货收货需要核对的信息' }))
  expect(ask).toHaveBeenCalledTimes(1)
  expect(ask.mock.calls[0]?.[0]).toContain('到货 #21')
  expect(ask.mock.calls[0]?.[0]).toContain('待办类型：待我收货')
  fireEvent.click(screen.getByRole('tab', { name: '库存台账' }))
  fireEvent.click(await screen.findByRole('button', { name: /^物料甲/ }))
  expect(screen.getByText('更多信息与帮助')).toBeTruthy()
  fireEvent.click(await screen.findByRole('button', { name: '汇总这条库存记录的关键信息' }))
  expect(ask).toHaveBeenCalledTimes(2)
  expect(ask.mock.calls[1]?.[0]).toContain('仓库=一仓')
})
it('我的物资待办支持关键词搜索与只看逾期和临期', async () => {
  const dated: MaterialSnapshot = {
    ...snapshot,
    arrivals: { state: 'ready', rows: [
      { id: 24, material_id: 1, material_name: '物料乙', arrived_qty: 2, arrived_date: '2099-01-01', received_by: 7, received_at: '' },
      { id: 25, material_id: 1, material_name: '物料丙', arrived_qty: 3, arrived_date: '2000-01-01', received_by: 7, received_at: '' },
    ] },
    'stock-checks': { state: 'ready', rows: [] },
  }
  render(<MaterialCenter t={t} source={async () => dated} access={async () => access} />)
  await screen.findByRole('heading', { name: '我的物资待办' })
  expect(screen.getAllByText(/到货 #24/).length).toBeGreaterThan(0)
  expect(screen.getAllByText(/到货 #25/).length).toBeGreaterThan(0)
  fireEvent.change(screen.getByLabelText('搜索我的物资待办'), { target: { value: '物料丙' } })
  expect(screen.getAllByText(/到货 #25/).length).toBeGreaterThan(0)
  expect(screen.queryByText(/到货 #24/)).toBeNull()
  fireEvent.change(screen.getByLabelText('搜索我的物资待办'), { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: '只看逾期与临期' }))
  expect(screen.getAllByText(/到货 #25/).length).toBeGreaterThan(0)
  expect(screen.queryByText(/到货 #24/)).toBeNull()
})
it('个人工作台概览明确提示逾期事项，不把逾期描述成暂无临期或逾期', () => {
  const queue = personalMaterialWorkbench(snapshot, access, t, new Date('2026-12-19T12:00:00+08:00'))
  expect(queue.kpis.find(kpi => kpi.key === 'all')?.detail).toBe('已逾期 2 项')
  expect(queue.groups[0]?.key).toBe('overdue')
})
it('待办行内提供确认收货快捷入口，点击直接进入二次确认', async () => {
  render(<MaterialCenter t={t} source={async () => snapshot} access={async () => access} write={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: '确认收货 · 到货 #21 · 物料甲' }))
  const dialog = within(await screen.findByRole('dialog', { name: /确认收货/ }))
  expect(dialog.getByLabelText(/收货数量/)).toBeTruthy()
})
it('岗位办理动线可直达到货、库存台账与盘点，并按待办理阶段筛选', async () => {
  render(<MaterialCenter t={t} source={async () => snapshot} access={async () => access} />)
  const flow = await screen.findByRole('region', { name: '物资岗位办理动线' })
  fireEvent.click(within(flow).getByRole('button', { name: /^到货收货/ }))
  expect(screen.getByRole('tab', { name: '到货与验收' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('button', { name: '待收货 (2)' }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.queryByRole('button', { name: /^到货 #23/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '已收货 (1)' }))
  expect(screen.queryByRole('button', { name: /^到货 #21/ })).toBeNull()
  expect(screen.getByRole('button', { name: /^到货 #23/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '物资工作台' }))
  const again = await screen.findByRole('region', { name: '物资岗位办理动线' })
  fireEvent.click(within(again).getByRole('button', { name: /^库存台账/ }))
  const topTabs = screen.getByRole('tablist', { name: '物资工作台信息范围' })
  expect(within(topTabs).getByRole('tab', { name: '库存台账' }).getAttribute('aria-selected')).toBe('true')
  expect(await screen.findByRole('button', { name: /^物料甲/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '物资工作台' }))
  const third = await screen.findByRole('region', { name: '物资岗位办理动线' })
  fireEvent.click(within(third).getByRole('button', { name: /^盘点差异/ }))
  expect(screen.getByRole('tab', { name: '盘点与差异' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByRole('button', { name: '待盘点 (2)' }).getAttribute('aria-pressed')).toBe('true')
})
it('仓库公共风险卡显示真实计数状态，点击可下钻到筛选后的台账并清除筛选', async () => {
  const risky: MaterialSnapshot = { ...snapshot,
    materials: { state: 'ready', rows: [
      { id: 1, code: 'MAT-1', name: '物料甲', unit: '件', status: 1 },
      { id: 2, code: 'MAT-2', name: '物料乙', unit: '件', status: 1 },
    ] },
    inventory: { state: 'ready', rows: [
      { id: 11, material_id: 1, material_name: '物料甲', warehouse: '一仓', quantity: -2, unit: '件' },
      { id: 12, material_id: 2, material_name: '物料乙', warehouse: '一仓', quantity: 5, unit: '件' },
    ] },
  }
  render(<MaterialCenter t={t} source={async () => risky} access={async () => access} />)
  const panel = await screen.findByRole('region', { name: '仓库公共风险' })
  expect(within(panel).getByRole('button', { name: /已建台账物料低于安全库存/ }).textContent).toContain('— — —')
  fireEvent.click(within(panel).getByRole('button', { name: /负库存台账/ }))
  const topTabs = screen.getByRole('tablist', { name: '物资工作台信息范围' })
  expect(within(topTabs).getByRole('tab', { name: '库存台账' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByText('当前查看：负库存台账 · 1 条')).toBeTruthy()
  expect(screen.getByRole('button', { name: /^物料甲/ })).toBeTruthy()
  expect(screen.queryByRole('button', { name: /^物料乙/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '清除筛选' }))
  expect(screen.getByRole('button', { name: /^物料乙/ })).toBeTruthy()
})
