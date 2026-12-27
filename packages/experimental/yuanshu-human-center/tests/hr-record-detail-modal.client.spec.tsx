// @vitest-environment jsdom
/** 人力单据详情弹窗测试：关键字检索、按标识定位与进入台账。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { HrRecordDetailModal } from '../src/client/modules/human-center/HrRecordDetailModal.tsx'
import type { HrResourceSchema } from '../src/client/modules/human-center/hr-resource-model.ts'

const source = vi.hoisted(() => ({ fetchHrRecordPage: vi.fn(), updateHrRecord: vi.fn() }))
vi.mock('../src/client/modules/human-center/hr-resource-source.ts', () => source)

afterEach(() => {
  cleanup()
  source.fetchHrRecordPage.mockReset()
  source.updateHrRecord.mockReset()
})

const schema: HrResourceSchema = {
  title: '劳动合同', description: '', statusField: 'status', states: ['SIGNED', 'EXPIRED'],
  statusLabels: { SIGNED: '已签署', EXPIRED: '已过期' }, transitions: ['SIGNED>EXPIRED'],
  fields: [
    { name: 'contract_no', title: '合同编号', type: 'string', widget: undefined, enumLabels: {} },
    { name: 'contract_type', title: '合同类型', type: 'string', widget: undefined, enumLabels: { FIXED: '固定期限' } },
    { name: 'status', title: '状态', type: 'string', widget: undefined, enumLabels: {} },
  ],
}

it('按关键字读取并展示单据字段，支持进入明细台账', async () => {
  source.fetchHrRecordPage.mockResolvedValue({
    items: [{ id: 140, contract_no: 'HT-1', contract_type: 'FIXED', status: 'SIGNED' }], total: 1,
  })
  const onClose = vi.fn()
  const onOpenLedger = vi.fn()
  render(<HrRecordDetailModal resource="contracts" keyword="HT-1" schemaMap={{ contracts: schema }}
    onClose={onClose} onOpenLedger={onOpenLedger} />)
  expect(source.fetchHrRecordPage).toHaveBeenCalledWith('contracts', expect.objectContaining({ keyword: 'HT-1' }), expect.anything())
  expect(await screen.findByRole('heading', { name: 'HT-1' })).toBeTruthy()
  expect(screen.getByText('固定期限')).toBeTruthy()
  expect(screen.getByText('劳动合同 · 已签署')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '在明细台账中查看' }))
  expect(onOpenLedger).toHaveBeenCalledWith('contracts', 'HT-1')
  fireEvent.click(screen.getByRole('button', { name: '关闭' }))
  expect(onClose).toHaveBeenCalled()
})

it('缺少关键字时按记录标识分页定位单据', async () => {
  source.fetchHrRecordPage.mockImplementation(async (_resource: string, query: { page: number }) =>
    query.page === 1
      ? { items: Array.from({ length: 50 }, (_, index) => ({ id: 500 + index, gross_cents: 7000 })), total: 60 }
      : { items: [{ id: 564, gross_cents: 8000 }], total: 60 })
  render(<HrRecordDetailModal resource="payroll-items" keyword="" recordId="564"
    schemaMap={{ 'payroll-items': { ...schema, title: '员工工资明细', statusField: undefined, states: [], statusLabels: {}, fields: [
      { name: 'gross_cents', title: '应发工资', type: 'string', widget: undefined, enumLabels: {} },
    ] } }} onClose={vi.fn()} onOpenLedger={vi.fn()} />)
  expect(await screen.findByRole('heading', { name: '80.00 元' })).toBeTruthy()
  expect(source.fetchHrRecordPage).toHaveBeenCalledTimes(2)
  expect(source.fetchHrRecordPage).toHaveBeenLastCalledWith('payroll-items',
    expect.objectContaining({ page: 2, keyword: '' }), expect.anything())
})

it('按关键字命中多条时允许切换查看并保留台账入口', async () => {
  source.fetchHrRecordPage.mockResolvedValue({
    items: [
      { id: 1, contract_no: 'HT-1', status: 'SIGNED' },
      { id: 2, contract_no: 'HT-2', status: 'SIGNED' },
    ],
    total: 2,
  })
  render(<HrRecordDetailModal resource="contracts" keyword="HT" schemaMap={{ contracts: schema }}
    onClose={vi.fn()} onOpenLedger={vi.fn()} />)
  const matches = await screen.findByRole('group', { name: '匹配单据' })
  expect(matches.textContent).toContain('HT-1')
  expect(matches.textContent).toContain('HT-2')
  expect(await screen.findByRole('heading', { name: 'HT-1' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'HT-2' }))
  await waitFor(() => { expect(screen.getByRole('heading', { name: 'HT-2' })).toBeTruthy() })
})

it('弹窗内可编辑并确认状态流转，成功后刷新单据详情', async () => {
  source.fetchHrRecordPage.mockResolvedValue({
    items: [{ id: 140, contract_no: 'HT-1', contract_type: 'FIXED', status: 'SIGNED' }], total: 1,
  })
  source.updateHrRecord.mockResolvedValue({ id: 140 })
  render(<HrRecordDetailModal resource="contracts" keyword="HT-1" schemaMap={{ contracts: schema }}
    onClose={vi.fn()} onOpenLedger={vi.fn()} />)
  expect(await screen.findByRole('heading', { name: 'HT-1' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '流转为已过期' }))
  expect(screen.getByText(/确认将「HT-1」流转为「已过期」/u)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '确认流转' }))
  await waitFor(() => {
    expect(source.updateHrRecord).toHaveBeenCalledWith('contracts', 140, { status: 'EXPIRED' }, expect.anything())
  })
  expect(await screen.findByText(/状态已更新为「已过期」/u)).toBeTruthy()
  await waitFor(() => { expect(source.fetchHrRecordPage).toHaveBeenCalledTimes(2) })
  fireEvent.click(screen.getByRole('button', { name: '编辑' }))
  expect(await screen.findByRole('dialog', { name: '编辑劳动合同' })).toBeTruthy()
})
