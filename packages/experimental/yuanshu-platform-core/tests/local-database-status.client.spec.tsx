// @vitest-environment jsdom
/** 本地库状态展示：未初始化不误报成功，实际失败可重新检测，状态使用现有同步卡片样式。 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { IntegrationStatusDialog } from '../src/client/app/IntegrationStatusDialog.tsx'
import type { IntegrationSnapshot } from '../src/client/app/integration-api.ts'
import { testIntegration } from '../src/client/app/integration-api.ts'
import { zh } from '../src/client/core/locales/locales.ts'
const snapshot: IntegrationSnapshot = {
  knowledge: { connected: false, state: 'missing', tools: null, checkedAt: null, errorCode: null, error: null },
  api: { connected: false, paths: null, operations: null, checkedAt: null, errorCode: null, error: null }, message: { connected: false },
}
const t = (key: keyof typeof zh) => zh[key]
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
it('增加独立本地数据库状态行，成功/未就绪/异常各自显示并支持重新检测', () => {
  const onTest = vi.fn()
  const props = { open: true, onClose: vi.fn(), t: t as never, testing: null, syncing: false, failed: false,
    onTest, onDetails: vi.fn() }
  const { rerender } = render(<IntegrationStatusDialog {...props} snapshot={snapshot} />)
  const card = () => within(screen.getByRole('region', { name: '本地数据库' }))
  expect(card().getByText('尚未就绪')).toBeTruthy()
  rerender(<IntegrationStatusDialog {...props} snapshot={{ ...snapshot,
    database: { connected: true, state: 'connected', checkedAt: '2026-12-05T00:00:00Z' } }} />)
  expect(card().getByText('已连接')).toBeTruthy()
  expect(card().getByText(/08:00:00/u)).toBeTruthy()
  fireEvent.click(card().getByRole('button', { name: '检测连接' }))
  expect(onTest).toHaveBeenCalledWith('database')
  rerender(<IntegrationStatusDialog {...props} snapshot={{ ...snapshot,
    database: { connected: false, state: 'failed', checkedAt: '2026-12-05T00:00:00Z' } }} />)
  expect(card().getByText('连接异常')).toBeTruthy()
  expect(card().getByRole('alert').textContent).toContain('读取失败')
  rerender(<IntegrationStatusDialog {...props} testing="database" snapshot={snapshot} />)
  expect(card().getByRole('button', { name: '检测中…' }).hasAttribute('disabled')).toBe(true)
})
it('手动本地库检测走同源状态接口，目标为 database', async () => {
  const request = vi.fn(async () => Response.json(snapshot))
  vi.stubGlobal('fetch', request)
  await testIntegration('database')
  expect(request).toHaveBeenCalledWith('/yuanshu-workbench/integration-status/test', expect.objectContaining({
    method: 'POST', body: JSON.stringify({ target: 'database' }),
  }))
})
