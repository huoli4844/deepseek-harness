// @vitest-environment jsdom
/** 物资中心渲染验证菜单、单位分组、真实空态、受限、期间与分页，不依赖真实后台和画布。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('../../yuanshu-doclib/src/client/charts/ChartView.tsx', () => ({ ChartView: ({ spec }: { spec: { title: string } }) => <div role="img" aria-label={spec.title} /> }))
import { MaterialCenter } from '../src/client/modules/material-center/index.ts'
import { zh } from '../src/client/core/locales/locales.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
import { menuForRole } from '../src/client/core/position-menus.ts'
import { flattenEntries } from '../src/client/core/menu-model.ts'
import type { MaterialSnapshot } from '../src/client/modules/material-center/model.ts'
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = (key, params) =>
  Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), strings[key] ?? key)
const snapshot: MaterialSnapshot = {
  materials: { state: 'ready', rows: Array.from({ length: 23 }, (_, i) => ({ id: i + 1, code: `MAT-${String(i + 1).padStart(2, '0')}`,
    name: `物料${i + 1}`, status: 1, unit: '件', material_type: 'assembly', critical_level: 'normal',
    category_code: 'A', safety_stock: 5, created_at: '2026-12-01T00:00:00Z' })) },
  'material-categories': { state: 'ready', rows: [{ id: 1, code: 'A', name: '结构件' }] },
  inventory: { state: 'denied' }, arrivals: { state: 'ready', rows: [{ id: 1, material_id: 1, arrived_date: '2026-12-01', arrived_qty: 10 }] },
  'stock-checks': { state: 'ready', rows: [] },
}
afterEach(cleanup)
it('业务应用展示物资中心且不再展示物料管理入口', () => {
  const entries = flattenEntries(menuForRole('project').find(section => section.id === 'business')?.entries ?? [])
  expect(entries.map(item => item.id)).toContain('material-center')
  expect(entries.map(item => item.id)).not.toContain('material-management')
  expect(zh['materialCenter.nav']).toBe('物资中心')
})
it('按真实数据显示单位和分类，受限与待接入不显示零；期间切换且重新进入页面会自动加载', async () => {
  const source = vi.fn(async () => snapshot)
  const view = render(<MaterialCenter t={t} source={source} />)
  await screen.findByRole('img', { name: '到货业务趋势' })
  expect(screen.getAllByText('权限受限').length).toBeGreaterThan(0)
  expect(screen.getAllByText('统计口径待接入')).toHaveLength(3)
  expect(screen.getByRole('button', { name: /结构件\s*23/u })).toBeTruthy()
  expect(screen.getByText('10')).toBeTruthy()
  expect(screen.getByRole('combobox', { name: '到货趋势期间' })).toHaveProperty('value', 'six-months')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'year' } })
  expect(screen.getByRole('combobox')).toHaveProperty('value', 'year')
  expect(screen.queryByRole('heading', { name: '物资中心' })).toBeNull()
  expect(screen.queryByRole('button', { name: '刷新' })).toBeNull()
  view.unmount()
  render(<MaterialCenter t={t} source={source} />)
  await waitFor(() => { expect(source).toHaveBeenCalledTimes(2) })
})
it('档案下钻支持排序后分页，显示业务中文和结果总数', async () => {
  render(<MaterialCenter t={t} source={async () => snapshot} />)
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
