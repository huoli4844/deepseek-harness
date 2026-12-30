// @vitest-environment jsdom
/** 插件管理实际组件的管理员、租户和表单状态渲染。 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PluginManagementContainer } from '../src/client/PluginManagementContainer.tsx'

const plugin = { id: 21, plugin_key: 'report-panel', name: '报表插件', scope: 'tenant', category: '办公',
  description: '生成报表', icon: 'chart', mandatory: true, published: false, tenant_enabled: false, allowed_version_range: '' }

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

function mockList(platformAdmin: boolean) {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
    Response.json({ data: { list: [plugin], total: 1, platform_admin: platformAdmin } }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

it('插件市场卡片悬停展示插件详情和版本管理提示', async () => {
  mockList(true)
  render(<PluginManagementContainer onBack={vi.fn()} />)
  const name = await screen.findByText('报表插件')
  const card = name.closest('article')
  expect(card).not.toBeNull()
  expect(screen.queryByRole('tooltip')).toBeNull()
  if (card !== null) fireEvent.mouseEnter(card)
  const tooltip = screen.getByRole('tooltip')
  expect(within(tooltip).getByText('插件标识')).toBeTruthy()
  expect(within(tooltip).getByText('report-panel')).toBeTruthy()
  expect(within(tooltip).getByText('生成报表')).toBeTruthy()
  if (card !== null) fireEvent.mouseLeave(card)
  expect(screen.queryByRole('tooltip')).toBeNull()
})

it('管理员看见后台插件并能打开包含配置和上传字段的登记表单', async () => {
  const fetchMock = mockList(true)
  render(<PluginManagementContainer onBack={vi.fn()} />)
  expect(await screen.findByText('报表插件')).toBeTruthy()
  expect(screen.queryByRole('textbox', { name: '搜索后台插件' })).toBeNull()
  expect(screen.getByRole('button', { name: '返回本机插件' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '登记并上传插件' }))
  expect(screen.getByRole('textbox', { name: '插件标识' })).toBeTruthy()
  expect(screen.getByRole('textbox', { name: '插件名称' })).toBeTruthy()
  expect(screen.getByRole('textbox', { name: '分类' })).toBeTruthy()
  expect(screen.getByText('插件 ZIP 包（服务端限制 50 MiB，上传请求限制 51 MiB）')).toBeTruthy()
  expect(screen.getByRole('button', { name: '提交' })).toBeTruthy()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('登记指定租户插件时从租户列表选择所属租户并默认当前租户', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/tenants')) {
      return Response.json({ code: 200, data: { list: [
        { id: 3, name: '少仕科技', code: 'shaoshi' },
        { id: 18, name: '航宇智造', code: 'hangyu' },
      ], total: 2 } })
    }
    return Response.json({ data: { list: [plugin], total: 1, platform_admin: true } })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<PluginManagementContainer onBack={vi.fn()} />)
  expect(await screen.findByText('报表插件')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '登记并上传插件' }))
  fireEvent.change(screen.getByRole('combobox', { name: '发布范围' }), { target: { value: 'tenant' } })
  const select = await screen.findByRole<HTMLSelectElement>('combobox', { name: '所属租户' })
  await screen.findByRole('option', { name: '少仕科技（shaoshi）' })
  await waitFor(() => { expect(select.value).toBe('18') })
  expect(screen.getByRole('option', { name: '航宇智造（hangyu）' })).toBeTruthy()
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: '平台共享（仅平台全局插件可开启）' }).disabled).toBe(true)
})

it('登记插件选择指定角色时加载当前租户角色列表', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/roles/all')) {
      return Response.json({ code: 200, data: [{ id: 51, name: '管理员', code: 'admin', status: 1 }] })
    }
    return Response.json({ data: { list: [plugin], total: 1, platform_admin: true } })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<PluginManagementContainer onBack={vi.fn()} />)
  expect(await screen.findByText('报表插件')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '登记并上传插件' }))
  fireEvent.change(screen.getByRole('combobox', { name: '访问模式' }), { target: { value: 'roles' } })
  expect(await screen.findByRole('checkbox', { name: '管理员（admin）' })).toBeTruthy()
  const rolesCall = fetchMock.mock.calls.find((call) => {
    const url = typeof call[0] === 'string' ? call[0] : call[0] instanceof URL ? call[0].href : call[0].url
    return url.startsWith('/yuanshu-skills/roles/all')
  })
  expect(new Headers(rolesCall?.[1]?.headers).get('x-active-tenant')).toBe('18')
})

it('租户管理员可查看启用状态和关联租户并编辑本租户插件', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
  const tenantPlugin = { ...plugin, owner_tenant_id: 3, tenant_enabled: true, published: true }
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/tenants')) {
      return Response.json({ code: 200, data: { list: [{ id: 3, name: '少仕科技', code: 'shaoshi' }], total: 1 } })
    }
    if (url.includes('/21')) return Response.json({ data: { plugin: tenantPlugin, versions: [] } })
    return Response.json({ data: { list: [tenantPlugin], total: 1, platform_admin: false } })
  })
  vi.stubGlobal('fetch', fetchMock)
  render(<PluginManagementContainer onBack={vi.fn()} />)
  expect(await screen.findByText('报表插件')).toBeTruthy()
  expect(await screen.findByText('租户已启用')).toBeTruthy()
  expect(await screen.findByText('关联租户 少仕科技（shaoshi）')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '编辑' }))
  expect((await screen.findByRole<HTMLInputElement>('textbox', { name: '插件名称' })).value).toBe('报表插件')
  expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '发布范围' }).disabled).toBe(true)
})

it('直接作为插件市场页签展示时不显示返回本机插件按钮，并回报总数', async () => {
  mockList(true)
  const onCountChange = vi.fn()
  render(<PluginManagementContainer onCountChange={onCountChange} />)
  expect(await screen.findByText('报表插件')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '返回本机插件' })).toBeNull()
  expect(onCountChange).toHaveBeenCalledWith(1)
})

it('插件市场无数据时使用统一空状态文案且不显示分页', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: { list: [], total: 0, platform_admin: true } })))
  render(<PluginManagementContainer emptyText="暂无记录。" searchEmptyText="没有匹配的条目。" />)
  expect(await screen.findByText('暂无记录。')).toBeTruthy()
  expect(screen.queryByText(/共 0 个插件/)).toBeNull()
  expect(screen.queryByRole('button', { name: '上一页' })).toBeNull()
  expect(screen.queryByRole('button', { name: '下一页' })).toBeNull()
})

it('使用市场页顶部搜索词查询后台插件且不再展示重复搜索框', async () => {
  const fetchMock = mockList(true)
  render(<PluginManagementContainer keyword=" 报表 " />)
  expect(await screen.findByText('报表插件')).toBeTruthy()
  expect(fetchMock.mock.calls[0]?.[0]).toContain('keyword=%E6%8A%A5%E8%A1%A8')
  expect(screen.queryByRole('textbox', { name: '搜索后台插件' })).toBeNull()
})

it('本地与后台插件版本不一致时卡片提醒并可下载后台新版本', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const versioned = { ...plugin, id: 21, plugin_key: 'dsh-local-report', name: '@deepseek-ai/dsh-local-report',
    published: true, tenant_enabled: true }
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/workbench-plugins?')) {
      return Response.json({ data: { list: [versioned], total: 1, platform_admin: false } })
    }
    if (url === '/yuanshu-skills/workbench-plugins/21') {
      return Response.json({ data: { plugin: versioned, versions: [
        { id: 31, plugin_id: 21, version: '2.0.0', filename: 'report-2.0.0.zip',
          workbench_version_range: '', release_notes: '', published: true, is_recommended: true },
      ] } })
    }
    if (url === '/yuanshu-skills/workbench-plugins/21/versions/31/download') {
      return new Response('zip-bytes', { status: 200, headers: { 'content-type': 'application/zip' } })
    }
    return Response.json({ data: {} })
  })
  vi.stubGlobal('fetch', fetchMock)
  const createObjectURL = vi.fn(() => 'blob:plugin-download')
  vi.stubGlobal('URL', class DownloadURL extends URL {
    static override createObjectURL = createObjectURL
    static override revokeObjectURL = vi.fn()
  })
  render(<PluginManagementContainer loadPlugins={async () => [
    { name: '@deepseek-ai/dsh-local-report', version: '1.0.0', description: '本地报表插件', enabled: true },
  ]} />)
  const note = await screen.findByRole('note')
  expect(note.textContent).toContain('版本不一致')
  expect(note.textContent).toContain('本地 1.0.0')
  expect(note.textContent).toContain('后台 2.0.0')
  fireEvent.click(screen.getByRole('button', { name: '下载新版本' }))
  await waitFor(() => {
    expect(fetchMock.mock.calls.some(call => call[0] === '/yuanshu-skills/workbench-plugins/21/versions/31/download')).toBe(true)
  })
  expect(createObjectURL).toHaveBeenCalled()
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
  expect((await screen.findByRole('alert')).textContent).toContain('无权限')
  expect(screen.getByText('为当前所属租户启用')).toBeTruthy()
  expect(screen.getByRole('button', { name: '取消' })).toBeTruthy()
  await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(3) })
})
