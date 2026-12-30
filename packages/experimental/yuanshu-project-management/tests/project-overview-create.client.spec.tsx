// @vitest-environment jsdom
/** 项目列表新建入口验证：按钮位于项目列表之上，使用正式字典并在回执关闭后刷新工作台。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { zh } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ProjectOverviewPanel } from '../src/client/modules/platform-home/ProjectWorkbenchOverview.tsx'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

const t = ((key: string, params?: Record<string, string>) => {
  const template = zh[key as keyof typeof zh] ?? key
  return params === undefined ? template : template.replace(/\{(\w+)\}/gu, (match: string, name: string) => params[name] ?? match)
}) as never

const home = {
  name: '',
  employee: { tenantId: '3', userId: 12 },
  rows: [],
  items: [],
  projects: [
    { code: 'A', name: '项目甲', stage: 'execution', status: 'active', riskLevel: 'low' },
    { code: 'B', name: '项目乙', stage: 'design', status: 'active', riskLevel: 'medium' },
  ],
}

function seedSession(): void {
  localStorage.setItem('workbench-client-token', 'employee')
  localStorage.setItem('yuanshu-active-tenant', 'shaoshi')
}

function mockFetch() {
  const dictionaries: Readonly<Record<string, readonly { value: string; label: string }[]>> = {
    shaoshi_stage: [{ value: 'design', label: '设计' }, { value: 'execution', label: '执行' }],
    shaoshi_status_59: [{ value: 'active', label: '进行中' }],
    ss_project_risk_level: [{ value: 'low', label: '低' }, { value: 'high', label: '高' }],
  }
  const fetcher = vi.fn(async (url: string) => {
    if (url.startsWith('/yuanshu-workbench/dicts/')) {
      return Response.json({ code: 200, data: dictionaries[url.replace('/yuanshu-workbench/dicts/', '')] ?? [] })
    }
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

it('项目列表上方提供新增项目入口，提交后关闭回执才刷新工作台项目列表', async () => {
  seedSession()
  mockFetch()
  const write = vi.fn(async () => undefined)
  const refresh = vi.fn()
  render(<ProjectOverviewPanel t={t} home={home} onSelectProject={vi.fn()} projectTab="overview"
    onProjectTabChange={vi.fn()} projectFilter="all" onProjectFilterChange={vi.fn()}
    write={write} onRefreshHome={refresh} />)

  const createButton = await screen.findByRole('button', { name: '新增项目' })
  await waitFor(() => { expect(createButton.hasAttribute('disabled')).toBe(false) })
  const search = screen.getByLabelText('搜索项目')
  expect(createButton.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(screen.getByRole('heading', { name: '项目列表' })).toBeTruthy()

  fireEvent.click(createButton)
  const dialog = within(await screen.findByRole('dialog', { name: /新增项目/ }))
  fireEvent.change(dialog.getByLabelText(/项目编码/), { target: { value: 'P001' } })
  fireEvent.change(dialog.getByLabelText(/项目名称/), { target: { value: '新项目' } })
  fireEvent.change(dialog.getByLabelText(/项目经理用户标识/), { target: { value: '12' } })
  expect(dialog.getByLabelText<HTMLSelectElement>(/当前阶段/).value).toBe('')
  fireEvent.change(dialog.getByLabelText(/当前阶段/), { target: { value: 'design' } })
  fireEvent.click(dialog.getByRole('button', { name: '下一步：确认提交' }))
  fireEvent.click(dialog.getByRole('button', { name: '确认创建项目' }))
  expect(await dialog.findByText('提交成功')).toBeTruthy()
  expect(write).toHaveBeenCalledWith('/api/v1/apps/shaoshi/projects', 'POST', expect.objectContaining({
    code: 'P001', name: '新项目', manager_user_id: 12, stage: 'design',
  }))
  expect(refresh).not.toHaveBeenCalled()
  fireEvent.click(dialog.getByRole('button', { name: '完成' }))
  await waitFor(() => { expect(refresh).toHaveBeenCalledTimes(1) })
})
