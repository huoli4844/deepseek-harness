// @vitest-environment jsdom
/** 数据同步弹窗详情按钮和格式化定义的展示测试。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { IntegrationStatusDialog } from '../src/client/app/IntegrationStatusDialog.tsx'
import { IntegrationDefinitionView } from '../src/client/app/IntegrationDefinitionView.tsx'
import { IntegrationCatalogDialog } from '../src/client/app/IntegrationCatalogDialog.tsx'
import { zh } from '../src/client/core/locales/locales.ts'

const t = (key: keyof typeof zh, params?: Record<string, string>) => {
  const value = zh[key]
  return Object.entries(params ?? {}).reduce((result, [name, text]) => result.replace(`{${name}}`, text), value)
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('两种接入状态都能打开各自目录详情', () => {
  const onDetails = vi.fn()
  render(<IntegrationStatusDialog open onClose={() => {}} t={t as never}
    snapshot={{ knowledge: { connected: true, state: 'connected', tools: 1, checkedAt: null, errorCode: null, error: null },
      api: { connected: true, paths: 1, operations: 1, checkedAt: null, errorCode: null, error: null },
      message: { connected: false } }} testing={null} syncing={false} failed={false}
    onTest={() => {}} onDetails={onDetails} />)
  const buttons = screen.getAllByRole('button', { name: '详情' })
  expect(buttons).toHaveLength(2)
  fireEvent.click(buttons[0]!)
  fireEvent.click(buttons[1]!)
  expect(onDetails.mock.calls).toEqual([['knowledge'], ['api']])
})

it('接口定义按请求、响应和引用结构分区格式化显示', () => {
  render(<IntegrationDefinitionView target="api" t={t as never}
    definition={{ method: 'POST', path: '/api/v1/projects', summary: '创建项目', operationId: 'createProject',
      tags: ['project'], requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Project' } } } },
      responses: { 201: { description: '创建成功' } }, schemas: { Project: { type: 'object' } } }} />)
  expect(screen.getByRole('heading', { name: '请求体' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '响应定义' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '引用的字段结构' })).toBeTruthy()
  expect(screen.getByText(/"Project": \{/u)).toBeTruthy()
})

it('接口列表点击后读取并显示对应定义', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(url.includes('/definition?')
    ? { definition: { method: 'POST', path: '/api/v1/projects', summary: '创建项目',
      requestBody: { content: { 'application/json': { schema: { type: 'object' } } } } } }
    : { total: 1, items: [{ method: 'POST', path: '/api/v1/projects', summary: '创建项目' }] })))
  render(<IntegrationCatalogDialog target="api" onClose={() => {}} t={t as never} />)
  fireEvent.click(await screen.findByRole('button', { name: /POST \/api\/v1\/projects/u }))
  expect(await screen.findByRole('heading', { name: 'POST /api/v1/projects' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: '请求体' })).toBeTruthy()
})

it('目录失败时区分登录失效和知识库未连接', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'credentials_expired' }, { status: 401 })))
  render(<IntegrationCatalogDialog target="knowledge" onClose={() => {}} t={t as never} />)
  expect(await screen.findByText('登录状态已失效，请重新登录后重试')).toBeTruthy()
  cleanup()
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'knowledge_unavailable' }, { status: 503 })))
  render(<IntegrationCatalogDialog target="knowledge" onClose={() => {}} t={t as never} />)
  expect(await screen.findByText('知识库尚未连接或授权，请先在接入状态中重新检测知识库连接')).toBeTruthy()
})
