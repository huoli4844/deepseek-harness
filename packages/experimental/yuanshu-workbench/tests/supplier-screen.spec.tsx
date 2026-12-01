// @vitest-environment jsdom
/** 供应商页面仅展示统计与评分，不再加载或展示供应商档案表格。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { zh } from '../src/client/core/locales/locales.ts'
import { SupplierManagementScreen } from '../src/client/modules/business-modules/SupplierManagementScreen.tsx'

const t = (key: keyof typeof zh, params?: Readonly<Record<string, unknown>>) => Object.entries(params ?? {}).reduce(
  (result, [name, value]) => result.replaceAll(`{${name}}`, String(value)), zh[key],
)
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

it('展示供应商统计和评分，省略档案表格与增删改操作', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ data: {
    items: [{ id: 1, code: 'S-1', name: '供应商甲', supplier_type: 'material', status: 1 }], total: 1,
  } }))
  vi.stubGlobal('fetch', fetchMock)
  render(<SupplierManagementScreen t={t} />)
  expect(await screen.findByRole('region', { name: '供应商评分统计' })).toBeDefined()
  expect(screen.queryByRole('form', { name: '搜索供应商' })).toBeNull()
  expect(screen.queryByRole('button', { name: '新增供应商' })).toBeNull()
  expect(screen.queryByRole('button', { name: '编辑供应商' })).toBeNull()
  expect(screen.queryByRole('button', { name: '删除供应商' })).toBeNull()
  expect(fetchMock.mock.calls.every(([url]) => typeof url === 'string' && !url.includes('page=1&page_size=20'))).toBe(true)
})
