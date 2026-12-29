// @vitest-environment jsdom
/** 我的工作台验证个人待办、快捷入口、风险下钻与身份不可用提示，不依赖真实业务服务。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@deepseek-ai/dsh-yuanshu-platform-core/client')>()
  const partial = await Promise.all([
    (async () => ({ ChartView: () => null }))(),
    (async () => ({ RoleBusinessFlow: () => null }))(),
  ])
  return Object.assign({}, actual, ...partial)
})
import { QualityCenter } from '../src/client/modules/quality-center/index.ts'
import { qualityPageNumbers } from '../src/client/modules/quality-center/QualityPagination.tsx'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { WorkbenchT } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualitySnapshot } from '../src/client/modules/quality-center/model.ts'

const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = (key, params) =>
  Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), strings[key] ?? key)
const empty: QualitySnapshot = {
  inspections: { state: 'ready', rows: [] },
  'ncm-orders': { state: 'ready', rows: [] },
  'quality-exceptions': { state: 'ready', rows: [] },
  'inspection-plans': { state: 'ready', rows: [] },
  arrivals: { state: 'ready', rows: [] },
  identity: { state: 'ready', userId: 7 },
}
afterEach(cleanup)

it('质量工作台默认展示当前员工负责和检验的个人待办，排除他人记录', async () => {
  const dueDeadline = new Date(Date.now() + 2 * 86_400_000).toISOString()
  const personal: QualitySnapshot = {
    ...empty,
    inspections: { state: 'ready', rows: [
      { id: 101, code: 'INSP-ME', inspector_user_id: 7, status: 'pending', conclusion: 'pending',
        inspected_qty: 10, defective_qty: 0, created_at: '2026-12-18T02:00:00Z' },
      { id: 102, code: 'INSP-OTHER', inspector_user_id: 8, status: 'pending', conclusion: 'pending' },
    ] },
    'ncm-orders': { state: 'ready', rows: [
      { id: 201, code: 'NCM-MINE', handler_user_id: 7, status: 'open', severity: 'major',
        deadline: '2000-01-01T00:00:00Z', defect_description: '尺寸超差' },
      { id: 202, code: 'NCM-OTHER', handler_user_id: 8, status: 'open', deadline: '2000-01-01T00:00:00Z' },
    ] },
    'quality-exceptions': { state: 'ready', rows: [
      { id: 301, code: 'EXC-MINE', title: '来料异常跟进', handler_user_id: 7, status: 'open',
        severity: 'major', deadline: dueDeadline, description: '批次异常' },
      { id: 302, code: 'EXC-ESC', title: '升级处理异常', handler_user_id: 8, escalated_to: 7, status: 'open',
        severity: 'minor', deadline: dueDeadline },
      { id: 303, code: 'EXC-CLOSED', handler_user_id: 7, status: 'closed', deadline: '2000-01-01T00:00:00Z' },
    ] },
  }
  const ask = vi.fn()
  render(<QualityCenter t={t} source={async () => personal} onAskAssistant={ask} />)
  const allKpi = await screen.findByRole('button', { name: /我的待处理/ })
  expect(allKpi.textContent).toContain('我的待处理4 项已逾期 1 项 · 七日内到期 2 项')
  expect(screen.getByRole('button', { name: /^待我检验/ })).toBeTruthy()
  expect(screen.getByText(/可直接办理 2 项/)).toBeTruthy()
  expect(screen.getByText('已逾期 · 1')).toBeTruthy()
  expect(screen.getByText('七日内到期 · 2')).toBeTruthy()
  expect(screen.getByText('待处理 · 1')).toBeTruthy()
  expect(screen.getAllByText('NCM-MINE').length).toBeGreaterThan(0)
  expect(screen.getByText('INSP-ME')).toBeTruthy()
  expect(screen.getByText('来料异常跟进')).toBeTruthy()
  expect(screen.getByText('升级处理异常')).toBeTruthy()
  expect(screen.queryByText('INSP-OTHER')).toBeNull()
  expect(screen.queryByText('NCM-OTHER')).toBeNull()
  expect(screen.queryByText('EXC-CLOSED')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '汇总我负责的这项不合格处置进展' }))
  expect(ask).toHaveBeenCalledTimes(1)
  expect(ask.mock.calls[0]?.[0]).toContain('NCM-MINE')
  expect(ask.mock.calls[0]?.[0]).toContain('待办类型：待我处理')
  fireEvent.click(screen.getByRole('button', { name: /^待我处理异常/ }))
  expect(screen.queryByText('NCM-MINE')).toBeNull()
  expect(screen.getAllByText('来料异常跟进').length).toBeGreaterThan(0)
  expect(screen.getAllByText('升级处理异常').length).toBeGreaterThan(0)
})
it('我的质量待办支持关键词搜索与只看逾期和临期', async () => {
  const personal: QualitySnapshot = {
    ...empty,
    inspections: { state: 'ready', rows: [
      { id: 101, code: 'INSP-ME', inspector_user_id: 7, status: 'pending', conclusion: 'pending',
        inspected_qty: 10, defective_qty: 0, created_at: '2026-12-18T02:00:00Z' },
    ] },
    'ncm-orders': { state: 'ready', rows: [
      { id: 201, code: 'NCM-MINE', handler_user_id: 7, status: 'open', severity: 'major',
        deadline: '2000-01-01T00:00:00Z', defect_description: '尺寸超差' },
    ] },
  }
  render(<QualityCenter t={t} source={async () => personal} />)
  await screen.findByRole('heading', { name: '我的质量待办' })
  expect(screen.getByText('INSP-ME')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('搜索我的质量待办'), { target: { value: 'NCM-MINE' } })
  expect(screen.getAllByText('NCM-MINE').length).toBeGreaterThan(0)
  expect(screen.queryByText('INSP-ME')).toBeNull()
  fireEvent.change(screen.getByLabelText('搜索我的质量待办'), { target: { value: '' } })
  fireEvent.click(screen.getByRole('button', { name: '只看逾期与临期' }))
  expect(screen.getAllByText('NCM-MINE').length).toBeGreaterThan(0)
  expect(screen.queryByText('INSP-ME')).toBeNull()
})
it('我的工作台快捷入口可进入对应业务台账与质量分析', async () => {
  render(<QualityCenter t={t} source={async () => empty} />)
  await screen.findByRole('heading', { name: '我的质量待办' })
  fireEvent.click(screen.getByRole('button', { name: /^质量异常/ }))
  expect(await screen.findByRole('heading', { name: '质量异常' })).toBeTruthy()
  fireEvent.click(screen.getByRole('tab', { name: '质量工作台' }))
  fireEvent.click(await screen.findByRole('button', { name: /^质量分析/ }))
  expect(await screen.findByRole('button', { name: '检验记录数 · 查看明细' })).toBeTruthy()
})
it('风险提示可直接筛选逾期与七日内到期个人待办', async () => {
  const dueDeadline = new Date(Date.now() + 2 * 86_400_000).toISOString()
  const personal: QualitySnapshot = {
    ...empty,
    'ncm-orders': { state: 'ready', rows: [
      { id: 201, code: 'NCM-MINE', handler_user_id: 7, status: 'open', severity: 'major',
        deadline: '2000-01-01T00:00:00Z', defect_description: '尺寸超差' },
    ] },
    'quality-exceptions': { state: 'ready', rows: [
      { id: 301, code: 'EXC-DUE', title: '到期异常', handler_user_id: 7, status: 'open',
        severity: 'minor', deadline: dueDeadline, description: '批次异常' },
    ] },
  }
  render(<QualityCenter t={t} source={async () => personal} />)
  await screen.findByRole('heading', { name: '我的质量待办' })
  fireEvent.click(await screen.findByRole('button', { name: '已逾期 1 项' }))
  expect(screen.getAllByText('NCM-MINE').length).toBeGreaterThan(0)
  expect(screen.queryByText('EXC-DUE')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '七日内到期 1 项' }))
  expect(screen.queryByText('NCM-MINE')).toBeNull()
  expect(screen.getAllByText('EXC-DUE').length).toBeGreaterThan(0)
})
it('无法确认当前员工身份时不冒充个人待办数量，仍保留业务台账快捷入口', async () => {
  render(<QualityCenter t={t} source={async () => ({ ...empty, identity: { state: 'denied' } })} />)
  await waitFor(() => { expect(screen.getByRole('alert').textContent).toContain('无法读取当前员工身份') })
  expect(screen.queryByText('我的待处理')).toBeNull()
  expect(screen.getByRole('button', { name: /^检验记录/ })).toBeTruthy()
})
it('分页页码按十页一组展示且最后一组不超过总页数', () => {
  expect(qualityPageNumbers(1, 3)).toEqual([1, 2, 3])
  expect(qualityPageNumbers(11, 25)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
  expect(qualityPageNumbers(21, 25)).toEqual([21, 22, 23, 24, 25])
})
