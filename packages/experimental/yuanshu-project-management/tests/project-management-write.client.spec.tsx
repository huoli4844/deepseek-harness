// @vitest-environment jsdom
/** 项目专题写入口渲染验证：预填、二次确认、提交回执刷新、权限失败保留输入与缺字段边界。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ProjectManagementDetails } from '../src/client/modules/platform-home/ProjectManagementDetails.tsx'
import { BusinessWriteError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

const t = ((key: string, params?: Record<string, string>) => {
  const template = zh[key as keyof typeof zh] ?? key
  return params === undefined ? template : template.replace(/\{(\w+)\}/gu, (match: string, name: string) => params[name] ?? match)
}) as never

const card = { code: 'A', name: '项目甲', stage: 'execution', status: 'active' }

function seedSession(): void {
  localStorage.setItem('workbench-client-token', 'employee')
  localStorage.setItem('yuanshu-active-tenant', 'shaoshi')
}

function mockFetch() {
  const fetcher = vi.fn(async (url: string) => {
    if (url === '/yuanshu-workbench/projects/A') {
      return Response.json({ code: 200, data: { project: {
        id: 1, code: 'A', name: '项目甲', manager_user_id: 8, stage: 'execution', status: 'active', risk_level: 'low',
        start_date: '2026-01-01', end_date: '2026-12-31', budget_amount: 1000, contract_amount: 1200, progress_percent: 40,
        goals: '按期交付', scope: '样机研制', description: '项目说明',
      } } })
    }
    if (url === '/yuanshu-workbench/projects/A/tasks') {
      return Response.json({ code: 200, data: { items: [
        { id: 3, name: '电机样机装配', status: 'in_progress', progress_percent: 60, description: '装配中' },
      ], total: 1 } })
    }
    if (url === '/yuanshu-workbench/projects/A/gates') {
      return Response.json({ code: 200, data: { items: [
        { id: 11, gate_code: 'G-03', gate_name: '样件评审门禁', gate_seq: 3, gate_status: 'pending',
          review_decision: '通过', review_minutes: '纪要先记', actual_date: '2026-12-22' },
        { id: 12, gate_name: '缺编码门禁' },
      ], total: 2 } })
    }
    if (url.startsWith('/yuanshu-workbench/projects/A/risks')) {
      return Response.json({ code: 200, data: { items: [
        { id: 7, title: '交付风险', status: 'open', risk_level: 'high' },
      ], total: 1 } })
    }
    if (url.startsWith('/yuanshu-workbench/projects/A/changes')) {
      return Response.json({ code: 200, data: { items: [
        { id: 9, title: '交付节点调整', status: 'pending' },
      ], total: 1 } })
    }
    if (url === '/yuanshu-workbench/projects/A/milestones') {
      return Response.json({ code: 200, data: { items: [
        { id: 4, name: '样件验证', plan_date: '2026-12-20', status: 'pending', progress_percent: 40, is_critical: true },
        { id: 5, plan_date: '2026-12-21', status: 'pending' },
      ], total: 2 } })
    }
    if (url.startsWith('/yuanshu-workbench/projects/A/deliveries')) {
      return Response.json({ code: 200, data: { items: [
        { id: 6, deliverables: '样机及检测报告', customer_receiver: '客户甲', status: 'pending', planned_date: '2026-12-25' },
      ], total: 1 } })
    }
    const dictionaries: Readonly<Record<string, readonly { value: string; label: string }[]>> = {
      ss_project_task_status: [{ value: 'in_progress', label: '进行中' }, { value: 'done', label: '已完成' }],
      ss_project_risk_level: [{ value: 'low', label: '低' }, { value: 'high', label: '高' }],
      ss_project_risk_status: [{ value: 'open', label: '待处理' }, { value: 'closed', label: '已关闭' }],
      ss_project_change_status: [{ value: 'pending', label: '待审批' }, { value: 'approved', label: '已批准' }],
      shaoshi_gate_status: [{ value: 'pending', label: '待评审' }, { value: 'passed', label: '通过' }],
      ss_project_milestone_status: [{ value: 'pending', label: '待完成' }, { value: 'completed', label: '已完成' }],
      ss_project_delivery_status: [{ value: 'pending', label: '待交付' }, { value: 'delivered', label: '已交付' }],
    }
    const name = url.replace('/yuanshu-workbench/dicts/', '')
    if (url.startsWith('/yuanshu-workbench/dicts/')) return Response.json({ code: 200, data: dictionaries[name] ?? [] })
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

it('项目任务经二次确认更新，权限不足保留输入，成功回执后重新读取当前任务', async () => {
  seedSession()
  const fetcher = mockFetch()
  const write = vi.fn()
    .mockRejectedValueOnce(new BusinessWriteError(403, '当前账号没有该操作的权限，或权限信息无法核实。'))
    .mockResolvedValueOnce(undefined)
  render(<ProjectManagementDetails card={card} tab="tasks" t={t} onTabChange={() => { }} write={write} />)
  fireEvent.click(await screen.findByRole('button', { name: '更新任务' }))
  const dialog = within(await screen.findByRole('dialog', { name: /更新任务/ }))
  expect(dialog.getByLabelText<HTMLInputElement>(/任务名称/).value).toBe('电机样机装配')
  fireEvent.change(dialog.getByLabelText(/状态/), { target: { value: 'done' } })
  fireEvent.change(dialog.getByLabelText(/进度/), { target: { value: '80' } })
  fireEvent.change(dialog.getByLabelText(/说明/), { target: { value: '完成装配' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  expect(dialog.getByText('已完成')).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: '确认更新任务' }))
  expect((await dialog.findByRole('alert')).textContent).toContain('当前账号没有该操作的权限')
  const body = { name: '电机样机装配', status: 'done', progress_percent: 80, description: '完成装配' }
  expect(write).toHaveBeenNthCalledWith(1, '/api/v1/apps/shaoshi/projects/A/tasks/3', 'PUT', body)
  fireEvent.click(dialog.getByRole('button', { name: '返回修改' }))
  expect(dialog.getByLabelText<HTMLSelectElement>(/状态/).value).toBe('done')
  expect(dialog.getByLabelText<HTMLInputElement>(/进度/).value).toBe('80')
  expect(dialog.getByLabelText<HTMLTextAreaElement>(/说明/).value).toBe('完成装配')
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认更新任务' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenNthCalledWith(2, '/api/v1/apps/shaoshi/projects/A/tasks/3', 'PUT', body)
  await waitFor(() => {
    expect(fetcher.mock.calls.filter(call => call[0] === '/yuanshu-workbench/projects/A/tasks')).toHaveLength(2)
  })
  fireEvent.click(dialog.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
})

it('项目门禁预填必填项并使用门禁状态字典，缺必填字段的行不提供可点击按钮', async () => {
  seedSession()
  mockFetch()
  const write = vi.fn(async () => undefined)
  render(<ProjectManagementDetails card={card} tab="gates" t={t} onTabChange={() => { }} write={write} />)
  expect(await screen.findByText('样件评审门禁')).toBeTruthy()
  expect(await screen.findByText('待评审')).toBeTruthy()
  expect(screen.getByText(/可在此办理：更新门禁/)).toBeTruthy()
  expect(screen.getByText(/部分记录信息不完整，暂不能办理更新/)).toBeTruthy()
  expect(screen.getAllByRole('button', { name: '更新门禁' })).toHaveLength(1)
  expect(screen.getByText('暂不可办理')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '更新门禁' }))
  const dialog = within(await screen.findByRole('dialog', { name: /更新门禁/ }))
  expect(dialog.getByLabelText<HTMLInputElement>(/门禁编码/).value).toBe('G-03')
  expect(dialog.getByLabelText<HTMLInputElement>(/门禁名称/).value).toBe('样件评审门禁')
  expect(dialog.getByLabelText<HTMLInputElement>(/门禁序号/).value).toBe('3')
  fireEvent.change(dialog.getByLabelText(/门禁状态/), { target: { value: 'passed' } })
  fireEvent.change(dialog.getByLabelText(/评审决策/), { target: { value: '通过' } })
  fireEvent.change(dialog.getByLabelText(/评审纪要/), { target: { value: '评审通过' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认更新门禁' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/projects/A/gates/11', 'PUT', {
    gate_code: 'G-03', gate_name: '样件评审门禁', gate_seq: 3, gate_status: 'passed',
    review_decision: '通过', review_minutes: '评审通过', actual_date: '2026-12-22',
  })
})

it('风险与变更子页签分别提供对应更新入口', async () => {
  seedSession()
  mockFetch()
  render(<ProjectManagementDetails card={card} tab="governance" t={t} onTabChange={() => { }} />)
  expect(await screen.findByRole('button', { name: '更新风险' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '项目变更' }))
  expect(await screen.findByRole('button', { name: '处理变更' })).toBeTruthy()
})

it('项目里程碑支持新增与更新，缺名称的行不提供更新按钮', async () => {
  seedSession()
  mockFetch()
  const write = vi.fn(async () => undefined)
  render(<ProjectManagementDetails card={card} tab="milestones" t={t} onTabChange={() => { }} write={write} />)
  expect(await screen.findByRole('button', { name: '新增里程碑' })).toBeTruthy()
  expect(screen.getAllByRole('button', { name: '更新里程碑' })).toHaveLength(1)
  expect(screen.getByText('暂不可办理')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '更新里程碑' }))
  const dialog = within(await screen.findByRole('dialog', { name: /更新里程碑/ }))
  expect(dialog.getByLabelText<HTMLInputElement>(/里程碑名称/).value).toBe('样件验证')
  expect(dialog.getByLabelText<HTMLInputElement>(/计划日期/).value).toBe('2026-12-20')
  fireEvent.change(dialog.getByLabelText(/状态/), { target: { value: 'completed' } })
  fireEvent.change(dialog.getByLabelText(/进度/), { target: { value: '100' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认更新里程碑' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/projects/A/milestones/4', 'PUT', expect.objectContaining({
    name: '样件验证', status: 'completed', progress_percent: 100, is_critical: true,
  }))
  fireEvent.click(dialog.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
  fireEvent.click(screen.getByRole('button', { name: '新增里程碑' }))
  const create = within(await screen.findByRole('dialog', { name: /新增里程碑/ }))
  fireEvent.change(create.getByLabelText(/里程碑名称/), { target: { value: '试产评审' } })
  fireEvent.click(create.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(create.getByRole('button', { name: '确认创建里程碑' }))
  expect(await create.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/projects/A/milestones', 'POST', expect.objectContaining({ name: '试产评审' }))
})

it('项目任务支持新增，提交路径与请求体来自确认表单', async () => {
  seedSession()
  mockFetch()
  const write = vi.fn(async () => undefined)
  render(<ProjectManagementDetails card={card} tab="tasks" t={t} onTabChange={() => { }} write={write} />)
  fireEvent.click(await screen.findByRole('button', { name: '新增任务' }))
  const dialog = within(await screen.findByRole('dialog', { name: /新增任务/ }))
  fireEvent.change(dialog.getByLabelText(/任务名称/), { target: { value: '试产准备' } })
  fireEvent.change(dialog.getByLabelText(/状态/), { target: { value: 'in_progress' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认创建任务' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/projects/A/tasks', 'POST', {
    name: '试产准备', status: 'in_progress',
  })
})

it('项目概览仅保留编辑项目入口，编辑回执关闭后才刷新工作台', async () => {
  seedSession()
  mockFetch()
  const write = vi.fn(async () => undefined)
  const refresh = vi.fn()
  render(<ProjectManagementDetails card={card} tab="overview" t={t} onTabChange={() => { }}
    write={write} onRefreshHome={refresh} />)
  expect(await screen.findByRole('button', { name: '编辑项目' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: '新增项目' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '编辑项目' }))
  const dialog = within(await screen.findByRole('dialog', { name: /编辑项目/ }))
  expect(dialog.getByLabelText<HTMLInputElement>(/项目编码/).value).toBe('A')
  expect(dialog.getByLabelText<HTMLInputElement>(/项目名称/).value).toBe('项目甲')
  expect(dialog.getByLabelText<HTMLInputElement>(/项目经理用户标识/).value).toBe('8')
  fireEvent.change(dialog.getByLabelText(/项目名称/), { target: { value: '项目甲（更新）' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认更新项目' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/projects/A', 'PUT', expect.objectContaining({
    code: 'A', name: '项目甲（更新）', manager_user_id: 8, stage: 'execution', status: 'active',
  }))
  expect(refresh).not.toHaveBeenCalled()
  fireEvent.click(dialog.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(refresh).toHaveBeenCalledTimes(1) })
})

it('项目交付支持新增与更新，缺必填字段的行不提供更新按钮', async () => {
  seedSession()
  mockFetch()
  const write = vi.fn(async () => undefined)
  render(<ProjectManagementDetails card={card} tab="deliveries" t={t} onTabChange={() => { }} write={write} />)
  expect(await screen.findByRole('button', { name: '新增交付' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '更新交付' }))
  const dialog = within(await screen.findByRole('dialog', { name: /更新交付/ }))
  expect(dialog.getByLabelText<HTMLInputElement>(/交付物/).value).toBe('样机及检测报告')
  expect(dialog.getByLabelText<HTMLInputElement>(/客户接收人/).value).toBe('客户甲')
  fireEvent.change(dialog.getByLabelText(/状态/), { target: { value: 'delivered' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认更新交付' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/projects/A/deliveries/6', 'PUT', expect.objectContaining({
    deliverables: '样机及检测报告', customer_receiver: '客户甲', status: 'delivered', planned_date: '2026-12-25',
  }))
})
