// @vitest-environment jsdom
/** 人力列表本地分页回归：每页最多十条，翻页切换数据，搜索与筛选回到第一页。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrArchiveTable } from '../src/client/modules/human-center/HrArchiveTable.tsx'
import { HrEmployeeChanges } from '../src/client/modules/human-center/HrEmployeeChanges.tsx'
import { HrOrgCatalogView } from '../src/client/modules/human-center/HrOrgCatalogView.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({ fetchHrRecordPage: vi.fn() }))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => source)

function schema(title: string, statusField: string, statusLabels: Readonly<Record<string, string>>,
  fields: readonly { name: string; title: string; enumLabels?: Readonly<Record<string, string>> }[] = []): HrResourceSchema {
  return {
    title, description: '', statusField, states: Object.keys(statusLabels), statusLabels,
    fields: fields.map(field => ({ ...field, type: 'string', widget: 'input', enumLabels: field.enumLabels ?? {} })),
  }
}

afterEach(() => { cleanup(); source.fetchHrRecordPage.mockReset() })

it('员工变动对照每页最多十条，搜索后回到第一页', async () => {
  const items = Array.from({ length: 25 }, (_, index) => ({
    id: index + 1, employee_id: 100 + index, change_no: `BD-${String(index + 1)}`,
    change_type: 'TRANSFER', effective_date: '2026-12-01', approval_status: 'APPLIED',
    _reference_labels: { employee_id: `员工 ${String(index + 1)}` },
  }))
  source.fetchHrRecordPage.mockImplementation(async () => ({ items, total: items.length }))
  const schemaMap = {
    'employee-changes': schema('员工变动', 'approval_status', { APPLIED: '已生效' }, [
      { name: 'change_type', title: '变动类型', enumLabels: { TRANSFER: '调岗' } },
    ]),
  }
  render(<HrEmployeeChanges schemaMap={schemaMap} today="2026-12-21" />)
  expect(await screen.findByText('员工 1')).toBeTruthy()
  expect(screen.getAllByRole('row')).toHaveLength(11)
  expect(screen.getByText('共 25 / 25 条')).toBeTruthy()
  fireEvent.click(within(screen.getByRole('navigation', { name: '员工变动分页' }))
    .getByRole('button', { name: '下一页' }))
  expect(screen.getByText('员工 11')).toBeTruthy()
  expect(screen.queryByText('员工 1')).toBeNull()
  fireEvent.click(within(screen.getByRole('navigation', { name: '员工变动分页' }))
    .getByRole('button', { name: '下一页' }))
  expect(screen.getAllByRole('row')).toHaveLength(6)
  expect(screen.getByText('员工 21')).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索员工变动' }), { target: { value: '员工 25' } })
  expect(screen.getByText('员工 25')).toBeTruthy()
  expect(screen.queryByRole('navigation', { name: '员工变动分页' })).toBeNull()
})

it('标准岗位卡片每页最多十张，搜索后回到第一页', async () => {
  const positions = Array.from({ length: 12 }, (_, index) => ({
    id: String(index + 1), name: `岗位 ${String(index + 1)}`, code: `P-${String(index + 1)}`,
    description: '职责说明', sequence: String(index + 1),
  }))
  render(<HrOrgCatalogView snapshot={{ positions: { state: 'ready', data: positions } }}
    loading={false} failed={false} reload={() => {}}
    onOpenLedger={() => {}} onCreatePosition={async () => {}} onUpdatePosition={async () => {}} />)
  expect(within(screen.getByRole('list', { name: '标准岗位列表' })).getAllByRole('listitem')).toHaveLength(10)
  fireEvent.click(within(screen.getByRole('navigation', { name: '标准岗位分页' }))
    .getByRole('button', { name: '下一页' }))
  expect(within(screen.getByRole('list', { name: '标准岗位列表' })).getAllByRole('listitem')).toHaveLength(2)
  fireEvent.change(screen.getByRole('searchbox', { name: '搜索岗位与职级' }), { target: { value: '岗位 12' } })
  expect(within(screen.getByRole('list', { name: '标准岗位列表' })).getAllByRole('listitem')).toHaveLength(1)
  expect(screen.queryByRole('navigation', { name: '标准岗位分页' })).toBeNull()
})

it('通用档案表格按每页十条分页并在筛选键变化后回到第一页', async () => {
  const columns = [{ key: 'name', label: '名称' }]
  const rows = Array.from({ length: 12 }, (_, index) => ({
    key: index + 1, cells: { name: `行 ${String(index + 1)}` },
  }))
  const view = render(<HrArchiveTable columns={columns} rows={rows} resetKey="all" ariaLabel="测试分页" />)
  expect(await screen.findByText('行 1')).toBeTruthy()
  expect(screen.getAllByRole('row')).toHaveLength(11)
  fireEvent.click(within(screen.getByRole('navigation', { name: '测试分页' }))
    .getByRole('button', { name: '下一页' }))
  expect(screen.getByText('行 11')).toBeTruthy()
  view.rerender(<HrArchiveTable columns={columns} rows={rows} resetKey="filtered" ariaLabel="测试分页" />)
  await waitFor(() => { expect(screen.getByText('行 1')).toBeTruthy() })
  expect(screen.queryByText('行 11')).toBeNull()
})
