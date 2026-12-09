// @vitest-environment jsdom
/** 飞书账号在数据同步中显示真实状态和用户名，不把缺失状态视为授权。 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { IntegrationStatusDialog } from '../src/client/app/IntegrationStatusDialog.tsx'
import type { IntegrationSnapshot } from '../src/client/app/integration-api.ts'
import { zh } from '../src/client/core/locales/locales.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
const strings: Readonly<Record<string, string>> = zh
const t: WorkbenchT = key => strings[key] ?? key
const snapshot: IntegrationSnapshot = {
  knowledge: { connected: false, state: 'missing', tools: null, checkedAt: null, errorCode: null, error: null },
  api: { connected: false, paths: null, operations: null, checkedAt: null, errorCode: null, error: null },
  message: { connected: false }, feishu: { state: 'connected', status: '已连接', detail: '当前账号：张三' },
}
afterEach(cleanup)
it('展示飞书账号，未连接时明确显示未授权', () => {
  const props = { open: true, onClose: vi.fn(), t, testing: null, syncing: false, failed: false, onTest: vi.fn(), onDetails: vi.fn() }
  const view = render(<IntegrationStatusDialog {...props} snapshot={snapshot} />)
  const row = () => within(screen.getByRole('region', { name: '飞书账号' }))
  expect(row().getByText('当前账号：张三')).toBeTruthy()
  view.rerender(<IntegrationStatusDialog {...props} snapshot={{ ...snapshot,
    feishu: { state: 'disconnected', status: '未授权', detail: null } }} />)
  expect(row().getByText('未授权')).toBeTruthy()
  expect(row().queryByText('已连接')).toBeNull()
})
