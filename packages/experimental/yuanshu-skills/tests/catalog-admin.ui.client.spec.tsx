// @vitest-environment jsdom
/** 元枢市场后台技能与智能体编辑删除的实际组件交互。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CatalogAdminDialog } from '../src/client/CatalogAdminDialog.tsx'
import { SkillsMarket } from '../src/client/SkillsMarket.tsx'
import { zh } from '../src/client/locales.ts'

const t: React.ComponentProps<typeof SkillsMarket>['t'] = (key, args) => Object.entries(args ?? {})
  .reduce<string>((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    String(Object.getOwnPropertyDescriptor(zh, key)?.value ?? key))

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

function jsonBody(init: RequestInit | undefined): unknown {
  return typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
}

function mockMarket() {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = init?.method ?? 'GET'
    if (url === '/yuanshu-skills/skills' && method === 'GET') {
      return Response.json({ data: { list: [{ id: 12, name: '周报助手', latest_version: '1.2.0', description: '生成周报' }] } })
    }
    if (url === '/yuanshu-skills/skills/12' && method === 'GET') {
      return Response.json({ data: { id: 12, name: 'weekly', display_name: '周报助手', description: '生成周报',
        category: 'office', version: '1.2.0', tags: ['办公'], content: '# 周报', author: '元枢' } })
    }
    if (url === '/yuanshu-skills/dicts/skill_category') {
      return Response.json({ data: [{ value: 'office', label: '办公', status: 1 }] })
    }
    if (url.startsWith('/yuanshu-workbench/skill-store/')) return Response.json({ data: [] })
    if (url === '/yuanshu-workbench/agent-store') {
      return Response.json({ data: { items: [{ code: 'report-agent', name: '报表智能体', description: '生成报表',
        tags: ['办公'], latest_version: '1.0.0' }] } })
    }
    if (url === '/yuanshu-workbench/agent-store/local') return Response.json({ data: [] })
    if (url.startsWith('/yuanshu-skills/workbench-plugins?')) {
      return Response.json({ data: { list: [], total: 0, platform_admin: false } })
    }
    return Response.json({ code: 200, data: {} })
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

it('市场卡片悬停展示完整详情并在移出后隐藏', async () => {
  mockMarket()
  render(<SkillsMarket t={t} loadPlugins={async () => []} loadAgentPresets={async () => []} />)
  const name = await screen.findByText('周报助手')
  const card = name.closest('article')
  expect(card).not.toBeNull()
  expect(screen.queryByRole('tooltip')).toBeNull()
  if (card !== null) fireEvent.mouseEnter(card)
  const tooltip = screen.getByRole('tooltip')
  expect(within(tooltip).getByText('类型')).toBeTruthy()
  expect(within(tooltip).getByText('元枢市场')).toBeTruthy()
  expect(within(tooltip).getAllByText('1.2.0').length).toBeGreaterThan(0)
  expect(within(tooltip).getByText('周报助手')).toBeTruthy()
  if (card !== null) fireEvent.mouseLeave(card)
  expect(screen.queryByRole('tooltip')).toBeNull()
})

it('后台技能卡片提供编辑操作并按变更字段提交后刷新市场', async () => {
  const fetchMock = mockMarket()
  render(<SkillsMarket t={t} loadPlugins={async () => []} loadAgentPresets={async () => []} />)
  expect(await screen.findByText('周报助手')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '编辑' }))
  const nameInput = await screen.findByRole<HTMLInputElement>('textbox', { name: '显示名称' })
  expect(nameInput.value).toBe('周报助手')
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '分类' }).value).toBe('office')
  fireEvent.change(nameInput, { target: { value: '周报助手新版' } })
  fireEvent.click(screen.getByRole('button', { name: '保存技能' }))
  await waitFor(() => {
    expect(fetchMock.mock.calls.some(call => call[0] === '/yuanshu-skills/skills/12'
      && call[1]?.method === 'PUT')).toBe(true)
  })
  const putCall = fetchMock.mock.calls.find(call => call[0] === '/yuanshu-skills/skills/12' && call[1]?.method === 'PUT')
  expect(jsonBody(putCall?.[1])).toEqual({ display_name: '周报助手新版' })
  expect(await screen.findByText('技能已保存')).toBeTruthy()
})

it('后台智能体卡片提供删除确认并调用智能体删除接口', async () => {
  const fetchMock = mockMarket()
  render(<SkillsMarket t={t} loadPlugins={async () => []} loadAgentPresets={async () => []} />)
  expect(await screen.findByText('周报助手')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /智能体市场/u }))
  expect(await screen.findByText('报表智能体')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '删除' }))
  expect(await screen.findByText(/确认删除智能体/u)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '确认删除' }))
  await waitFor(() => {
    expect(fetchMock.mock.calls.some(call => call[0] === '/yuanshu-skills/agents/report-agent'
      && call[1]?.method === 'DELETE')).toBe(true)
  })
  expect(await screen.findByText('智能体已删除')).toBeTruthy()
})

it('智能体编辑弹窗保留编码并提交完整保存字段', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    Response.json({ code: 200, data: {} }))
  vi.stubGlobal('fetch', fetchMock)
  const onClose = vi.fn()
  render(<CatalogAdminDialog target={{ kind: 'agent', mode: 'edit', id: 'report-agent', name: '报表智能体',
    description: '生成报表', tags: ['办公'] }} onClose={onClose} />)
  expect(screen.getByText(/智能体编码：report-agent/u)).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: '新报表智能体' } })
  fireEvent.click(screen.getByRole('button', { name: '保存智能体' }))
  await waitFor(() => { expect(onClose).toHaveBeenCalledWith('智能体已保存') })
  expect(fetchMock.mock.calls[0]?.[0]).toBe('/yuanshu-skills/agents')
  expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST')
  expect(jsonBody(fetchMock.mock.calls[0]?.[1])).toEqual({
    code: 'report-agent', name: '新报表智能体', description: '生成报表', tags: ['办公'],
  })
})
