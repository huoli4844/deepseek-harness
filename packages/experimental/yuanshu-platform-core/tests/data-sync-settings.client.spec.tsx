// @vitest-environment jsdom
/** 数据同步设置验证：正文直接显示、检测等待、失败保留与重试，不访问真实服务。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DataSyncSettings } from '../src/client/app/settings/DataSyncSettings.tsx'
import { zh } from '../src/client/core/locales/locales.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
import type { IntegrationSnapshot } from '../src/client/app/integration-api.ts'
const api = vi.hoisted(() => ({ read: vi.fn(), test: vi.fn() }))
vi.mock('../src/client/app/integration-api.ts', () => ({
  fetchIntegrationStatus: api.read, testIntegration: api.test,
  fetchIntegrationCatalog: vi.fn(), fetchIntegrationDefinition: vi.fn(),
}))
const t: WorkbenchT = (key, args) => Object.entries(args ?? {}).reduce<string>((text, [name, value]) =>
  text.replaceAll(`{${name}}`, String(value)), String(Object.getOwnPropertyDescriptor(zh, key)?.value ?? key))
const snapshot: IntegrationSnapshot = {
  knowledge: { connected: true, state: 'connected', tools: 7, checkedAt: null, errorCode: null, error: null },
  api: { connected: true, paths: 8, operations: 9, checkedAt: null, errorCode: null, error: null },
  database: { connected: true, state: 'connected', checkedAt: null }, message: { connected: false },
}
afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); localStorage.clear() })
it('知识库未连接时自动按当前账号重新授权、轮询状态并刷新工具目录', async () => {
  const disconnected: IntegrationSnapshot = {
    ...snapshot,
    knowledge: { connected: false, state: 'waiting-authorization', tools: null, checkedAt: null,
      errorCode: 'MCP_AUTH_REQUIRED', error: null },
  }
  api.read.mockResolvedValueOnce(disconnected).mockResolvedValue(snapshot)
  api.test.mockResolvedValue(snapshot)
  const fetcher = vi.fn(async () => Response.json({}))
  vi.stubGlobal('fetch', fetcher)
  localStorage.setItem('workbench-client-token', 'employee-token')
  localStorage.setItem('yuanshu-active-tenant', 'shaoshi')
  render(<DataSyncSettings t={t} />)
  await waitFor(() => { expect(api.test).toHaveBeenCalledWith('knowledge', true) }, { timeout: 3000 })
  expect(fetcher).toHaveBeenCalledWith('/yuanshu-workbench/mcp-capabilities/login', expect.any(Object))
  expect(api.read.mock.calls.length).toBeGreaterThanOrEqual(2)
})

it('原生设置直接显示连接状态，手动检测失败后正文保留，可再次检测', async () => {
  api.read.mockResolvedValue(snapshot)
  api.test.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(snapshot)
  render(<DataSyncSettings t={t} />)
  await waitFor(() => { expect(api.read).toHaveBeenCalledOnce() })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.getByText('本地数据库')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '检测连接' }))
  await waitFor(() => { expect(screen.getByText(zh['sync.failed'])).toBeDefined() })
  expect(screen.getByText('本地数据库')).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '检测连接' }))
  await waitFor(() => { expect(api.test).toHaveBeenCalledTimes(2) })
  await waitFor(() => { expect(screen.queryByText(zh['sync.failed'])).toBeNull() })
})
