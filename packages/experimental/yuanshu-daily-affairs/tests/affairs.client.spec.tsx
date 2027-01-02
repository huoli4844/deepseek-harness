// @vitest-environment jsdom
/** 常用办理测试：权限能力、申请与公告映射、受限状态与办理提交流程，不访问真实网络。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { DailyAffairsPanel } from '../src/client/affairs/components/DailyAffairsPanel.tsx'
import {
  buildAffairsCards,
  parseMyExpenseReports,
  parseMyRequisitions,
  parseNotices,
  statusLabel,
} from '../src/client/affairs/affairs-viewmodel.ts'
import type { AffairsSource } from '../src/client/affairs/affairs-source.ts'

afterEach(cleanup)

function ready(permissions: readonly string[]): PersonalAccess {
  return { state: 'ready', userId: 7, permissions }
}

function fakeSource(overrides: Partial<AffairsSource> = {}): AffairsSource {
  return {
    loadRequisitions: vi.fn(async () => ({ total: 1, items: [
      { id: 11, code: 'PR-001', status: 'pending', purpose: '办公用品', required_date: '2027-01-10',
        applicant_user_id: 7, created_at: '2027-01-02T09:00:00+08:00' },
      { id: 12, code: 'PR-002', status: 'draft', purpose: '他人申请', applicant_user_id: 9 },
    ] })),
    loadExpenseReports: vi.fn(async () => ({ total: 0, items: [] })),
    loadNotices: vi.fn(async () => ({ code: 200, data: [
      { id: 1, title: '春节放假通知', content: '1 月 28 日至 2 月 4 日放假', creator: '行政部',
        start_time: '2027-01-20', end_time: '2027-02-04' },
    ] })),
    createRequisition: vi.fn(async () => ({ id: 21, code: 'PR-021', total_amount: 0 })),
    createExpenseReport: vi.fn(async () => ({ id: 31, report_no: 'ER-031', status: 'draft' })),
    addExpenseLine: vi.fn(async () => ({ id: 41 })),
    submitExpenseReport: vi.fn(async () => ({ id: 31, action: 'submitted' })),
    ...overrides,
  }
}

describe('常用办理视图模型', () => {
  it('按当前员工权限判断请购与报销能力，请假接口未接入', () => {
    const allowed = buildAffairsCards(ready([
      'shaoshi.business.procurement.requisitions:create',
      'shaoshi.business.finance.payments:create',
    ]))
    expect(allowed.map(card => card.capability)).toEqual(['available', 'available', 'not-connected'])
    const denied = buildAffairsCards(ready([]))
    expect(denied.map(card => card.capability)).toEqual(['denied', 'denied', 'not-connected'])
    expect(denied[0]?.statusText).toContain('未开通')
  })

  it('我的请购只保留当前员工发起的单据并翻译已知状态', () => {
    const rows = parseMyRequisitions({ total: 2, items: [
      { id: 11, code: 'PR-001', status: 'pending', purpose: '办公用品', applicant_user_id: 7, required_date: '2027-01-10' },
      { id: 12, code: 'PR-002', status: 'draft', purpose: '他人申请', applicant_user_id: 9 },
    ] }, 7)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ title: 'PR-001', status: '待审批', statusRaw: 'pending' })
    expect(rows[0]?.summary).toContain('办公用品')
    expect(statusLabel('unknown-status')).toBe('状态待核实')
  })

  it('报销单缺少归属字段时明确标记无法筛选本人单据', () => {
    const unknown = parseMyExpenseReports({ total: 1, items: [{ id: 31, report_no: 'ER-031', status: 'draft' }] }, 7)
    expect(unknown).toEqual({ rows: [], ownershipKnown: false })
    const known = parseMyExpenseReports({ total: 2, items: [
      { id: 31, report_no: 'ER-031', status: 'submitted', reason: '差旅', created_by: 7, expense_date: '2027-01-02' },
      { id: 32, report_no: 'ER-032', status: 'draft', reason: '他人', created_by: 9 },
    ] }, 7)
    expect(known.ownershipKnown).toBe(true)
    expect(known.rows).toHaveLength(1)
    expect(known.rows[0]).toMatchObject({ title: 'ER-031', status: '已提交' })
  })

  it('公告兼容统一响应信封并映射生效时间', () => {
    const rows = parseNotices({ code: 200, data: [
      { id: 1, title: '春节放假通知', content: '放假安排', creator: '行政部', start_time: '2027-01-20', end_time: '2027-02-04' },
    ] })
    expect(rows).toEqual([{
      id: '1', title: '春节放假通知', content: '放假安排',
      effectiveRange: '2027-01-20 至 2027-02-04', creator: '行政部',
    }])
  })
})

describe('常用办理页面', () => {
  it('展示常用办理、本人请购与公告，并在弹窗中提交请购申请', async () => {
    const source = fakeSource()
    render(<DailyAffairsPanel source={source} accessReader={async () => ready([
      'shaoshi.business.procurement.requisitions:create',
    ])} />)
    expect(await screen.findByRole('heading', { name: '常用办理' })).toBeTruthy()
    expect(await screen.findByText('PR-001')).toBeTruthy()
    expect(screen.queryByText('PR-002')).toBeNull()
    expect(await screen.findByText('春节放假通知')).toBeTruthy()
    expect(screen.getByRole('button', { name: '发起报销' }).matches(':disabled')).toBe(true)
    expect(screen.getByRole('button', { name: '发起请假' }).getAttribute('title')).toContain('尚未提供')
    fireEvent.click(screen.getByRole('button', { name: '发起请购' }))
    expect(await screen.findByRole('dialog', { name: '发起请购申请' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/请购用途/u), { target: { value: '采购办公用品' } })
    fireEvent.click(screen.getByRole('button', { name: '下一步：确认提交' }))
    fireEvent.click(screen.getByRole('button', { name: '确认提交请购' }))
    await waitFor(() => { expect(source.createRequisition).toHaveBeenCalled() })
    expect(source.createRequisition).toHaveBeenCalledWith({ purpose: '采购办公用品' }, expect.anything())
    expect(await screen.findByText(/请购单已创建（编号 PR-021）/u)).toBeTruthy()
  })

  it('报销申请依次创建主单、登记明细并提交，展示成功回执', async () => {
    const source = fakeSource()
    render(<DailyAffairsPanel source={source} accessReader={async () => ready([
      'shaoshi.business.finance.payments:create',
      'shaoshi.business.finance.payments:update',
    ])} />)
    expect(await screen.findByRole('heading', { name: '常用办理' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '发起报销' }))
    expect(await screen.findByRole('dialog', { name: '发起报销申请' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/报销事由/u), { target: { value: '客户拜访差旅' } })
    fireEvent.change(screen.getByLabelText('费用日期'), { target: { value: '2027-01-02' } })
    fireEvent.change(screen.getByLabelText(/报销金额/u), { target: { value: '128.50' } })
    fireEvent.click(screen.getByRole('button', { name: '下一步：确认提交' }))
    fireEvent.click(screen.getByRole('button', { name: '确认提交报销申请' }))
    await waitFor(() => { expect(source.submitExpenseReport).toHaveBeenCalledWith('31', expect.anything()) })
    expect(source.createExpenseReport).toHaveBeenCalledWith(
      { reason: '客户拜访差旅', expense_date: '2027-01-02' }, expect.anything())
    expect(source.addExpenseLine).toHaveBeenCalledWith('31',
      { total_amount: 128.5, expense_date: '2027-01-02', confirm: false }, expect.anything())
    expect(await screen.findByText(/报销申请已提交（单号 ER-031）/u)).toBeTruthy()
  })

  it('权限受限时禁用办理入口并展示受限说明', async () => {
    const source = fakeSource()
    render(<DailyAffairsPanel source={source} accessReader={async () => ({ state: 'denied' })} />)
    expect(await screen.findByRole('heading', { name: '常用办理' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '发起请购' }).matches(':disabled')).toBe(true)
    expect(await screen.findAllByText(/未开通该办理的读取权限/u)).toHaveLength(2)
    expect(source.loadRequisitions).not.toHaveBeenCalled()
  })
})
