// @vitest-environment jsdom
/** 插件管理实际组件的管理员、租户和表单状态渲染。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PluginManagementContainer } from '../src/client/PluginManagementContainer.tsx'

const plugin = { id: 21, plugin_key: 'report-panel', name: '报表插件', scope: 'tenant', category: '办公',
  description: '生成报表', icon: 'chart', mandatory: true, published: false, tenant_enabled: false, allowed_version_range: '' }

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

function mockList(platformAdmin: boolean) {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const fetchMock = vi.fn(async () => Response.json({ data: { list: [plugin], total: 1, platform_admin: platformAdmin } }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

it('管理员看见后台插件并能打开包含配置和上传字段的登记表单', async () => {
  const fetchMock = mockList(true)
  render(<PluginManagementContainer onBack={vi.fn()} />)
  expect(await screen.findByText('报表插件')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '登记并上传插件' }))
  expect(screen.getByRole('textbox', { name: '插件标识' })).toBeTruthy()
  expect(screen.getByRole('textbox', { name: '插件名称' })).toBeTruthy()
  expect(screen.getByRole('textbox', { name: '分类' })).toBeTruthy()
  expect(screen.getByText('插件 ZIP 包（服务端限制 50 MiB，上传请求限制 51 MiB）')).toBeTruthy()
  expect(screen.getByRole('button', { name: '提交' })).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('租户管理员可见租户配置，写入失败时保留弹窗和错误原因', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.includes('/tenant-settings')) return Response.json({ code: 403, message: '无权限' }, { status: 403 })
    if (url.includes('/21')) return Response.json({ data: { plugin, versions: [] } })
    return Response.json({ data: { list: [plugin], total: 1, platform_admin: false } })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<PluginManagementContainer onBack={vi.fn()} />)
  expect(await screen.findByText('报表插件')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登记并上传插件' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '租户配置' }))
  fireEvent.click(await screen.findByRole('button', { name: '提交' }))
  expect((await screen.findByRole('alert')).textContent).toContain('当前账号没有插件管理权限')
  expect(screen.getByText('为当前所属租户启用')).toBeTruthy()
  expect(screen.getByRole('button', { name: '取消' })).toBeTruthy()
  await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(3) })
})
