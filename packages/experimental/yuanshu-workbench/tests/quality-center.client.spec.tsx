// @vitest-environment jsdom
/** 质量中心渲染验证降级、期间切换、明细排序分页和切页加载；图表引擎隔离，避免依赖画布。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('../../yuanshu-doclib/src/client/charts/ChartView.tsx', () => ({ ChartView: ({ spec }: { spec: { title: string } }) => <div role="img" aria-label={spec.title} /> }))
import { QualityCenter } from '../src/client/modules/quality-center/index.ts'
import { QualityKpis } from '../src/client/modules/quality-center/QualityOverview.tsx'
import { zh } from '../src/client/core/locales/locales.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
import type { QualitySnapshot } from '../src/client/modules/quality-center/model.ts'
import { menuForRole } from '../src/client/core/position-menus.ts'
import { flattenEntries } from '../src/client/core/menu-model.ts'
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = (key, params) =>
  Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), strings[key] ?? key)
const snapshot: QualitySnapshot = {
  inspections: { state: 'ready', rows: Array.from({ length: 23 }, (_, i) => ({ id: i + 1, code: `INSP-${String(i + 1).padStart(2, '0')}`,
    inspected_qty: 10, defective_qty: 1, status: 'completed', conclusion: 'FAILED', created_at: '2026-11-25T10:00:00Z' })) },
  'ncm-orders': { state: 'denied' }, 'quality-exceptions': { state: 'ready', rows: [] }, arrivals: { state: 'ready', rows: [] },
}
afterEach(cleanup)
it('质量岗位平铺显示质量中心并置顶，菜单名称提供中文', () => {
  for (const role of ['quality', 'assurance'] as const) {
    const entries = flattenEntries(menuForRole(role).find(section => section.id === 'business')!.entries)
    expect(entries[0]?.id).toBe('quality-center')
    expect(entries[0]?.label).toBe('quality.nav')
  }
  expect(zh['quality.nav']).toBe('质量中心')
})
it('检验记录数卡片只保留标题和数值，不在下方重复显示单位', () => {
  const { container } = render(<QualityKpis t={t} onDetails={() => {}} metrics={[{ id: 'records', state: 'ready', value: 1,
    unit: 'records', points: [], records: [] }]} />)
  expect(container.textContent).toBe('检验记录数1')
})
it('点击顶部统计卡片打开对应明细', async () => {
  render(<QualityCenter t={t} source={async () => snapshot} />)
  const card = await screen.findByRole('button', { name: '检验记录数 · 查看明细' })
  await waitFor(() => { expect(card.hasAttribute('disabled')).toBe(false) })
  fireEvent.click(within(card).getByText('23'))
  const dialog = within(await screen.findByRole('dialog', { name: '检验记录数' }))
  expect(dialog.getByText('当前结果总数')).toBeTruthy()
  expect(dialog.getByText('23')).toBeTruthy()
})
it('质量读取受限时顶部统计卡片不可操作', async () => {
  render(<QualityCenter t={t} source={async () => ({ ...snapshot, inspections: { state: 'denied' } })} />)
  const card = await screen.findByRole('button', { name: '检验记录数 · 查看明细' })
  await waitFor(() => { expect(within(card).getByText('权限受限')).toBeTruthy() })
  expect(card.hasAttribute('disabled')).toBe(true)
})
it('有权限的数据正常显示，受限和未接入指标不冒充零；期间可切换且重新进入页面会自动加载', async () => {
  const source = vi.fn(async () => snapshot)
  const view = render(<QualityCenter t={t} source={source} />)
  await screen.findByRole('img', { name: '检验数量趋势' })
  expect(screen.getAllByText('权限受限').length).toBeGreaterThan(0)
  expect(screen.getAllByText('暂不支持统计').length).toBe(3)
  expect(screen.getByRole('combobox', { name: '趋势统计期间' })).toHaveProperty('value', 'six-months')
  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'year' } })
  expect(screen.getByRole('combobox')).toHaveProperty('value', 'year')
  expect(screen.queryByRole('heading', { name: '质量中心' })).toBeNull()
  expect(screen.queryByRole('button', { name: '刷新' })).toBeNull()
  view.unmount()
  render(<QualityCenter t={t} source={source} />)
  await waitFor(() => { expect(source).toHaveBeenCalledTimes(2) })
})
it('明细展示准确总数、完整列表分页及中文结论，排序先于分页', async () => {
  render(<QualityCenter t={t} source={async () => snapshot} />)
  const open = await screen.findByRole('button', { name: '检验结论分布 · 查看明细' })
  await waitFor(() => { expect(open.hasAttribute('disabled')).toBe(false) })
  fireEvent.click(open)
  const dialog = within(await screen.findByRole('dialog', { name: '检验结论分布' }))
  expect(dialog.getByText('当前结果总数')).toBeTruthy()
  expect(dialog.getByText('23')).toBeTruthy()
  expect(dialog.getAllByText('不合格')).toHaveLength(20)
  fireEvent.click(dialog.getByRole('button', { name: '编码' }))
  expect(dialog.getByText('INSP-01')).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: '转到第 2 页' }))
  expect(dialog.getAllByText('不合格')).toHaveLength(3)
  expect(dialog.getByText('INSP-23')).toBeTruthy()
})
