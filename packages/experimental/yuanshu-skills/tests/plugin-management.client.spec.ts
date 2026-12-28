// @vitest-environment jsdom
/** 插件管理的认证、分页、完整更新和上传请求。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createWorkbenchPlugin, downloadWorkbenchPluginVersion, fetchTenantPlugins, findPluginVersionMismatches,
  listRoleOptions, listTenantOptions, listWorkbenchPlugins, packageLocalPlugin,
  saveWorkbenchPluginRoles, updateWorkbenchPlugin, updateWorkbenchPluginVersion, uploadWorkbenchPluginVersion }
  from '../src/client/plugin-source.ts'
import { parsePluginDetail } from '../src/client/plugin-response.ts'
import { backendPluginVersion, pluginInputFromDraft, pluginMatchesLocal, EMPTY_PLUGIN_DRAFT, validatePluginDraft } from '../src/client/plugin-viewmodel.ts'
import { compareVersions, versionsMismatch } from '../src/client/version-mismatch.ts'
import { executePluginOperation } from '../src/client/plugin-operation.ts'
import type { PluginDraft } from '../src/client/plugin-model.ts'

const PLUGIN = { id: 21, plugin_key: 'report-panel', name: '报表插件', scope: 'tenant', category: '办公', description: '生成报表',
  icon: 'chart', mandatory: true, published: false, tenant_enabled: false, allowed_version_range: '' }
const DRAFT: PluginDraft = { ...EMPTY_PLUGIN_DRAFT, pluginKey: 'report-panel', name: '报表插件', scope: 'tenant',
  category: '办公', description: '生成报表', icon: 'chart', ownerTenantId: '18', mandatory: true, version: '1.2.0',
  workbenchVersionRange: '>=1.0.0', releaseNotes: '首次发布', file: new File(['zip'], 'report.zip', { type: 'application/zip' }) }

function mockResponse(data: unknown, status = 200) {
  const mock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({ code: status, data }, { status }))
  vi.stubGlobal('fetch', mock)
  localStorage.setItem('workbench-client-token', 'employee-token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  return mock
}

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals() })

it('创建配置按正式字段提交并只在租户范围携带所属租户', () => {
  expect(pluginInputFromDraft(DRAFT)).toEqual({ plugin_key: 'report-panel', name: '报表插件', scope: 'tenant',
    category: '办公', description: '生成报表', icon: 'chart', mandatory: true, published: false, platformShared: false,
    owner_tenant_id: 18 })
  expect(pluginInputFromDraft({ ...DRAFT, scope: 'global' })).not.toHaveProperty('owner_tenant_id')
  expect(pluginInputFromDraft({ ...DRAFT, scope: 'global', platformShared: true })).toMatchObject({ platformShared: true })
})

it('分页查询将搜索传给后台并携带当前员工和租户', async () => {
  const fetchMock = mockResponse({ list: [PLUGIN], total: 25, platform_admin: true })
  await expect(listWorkbenchPlugins({ keyword: '报表', page: 2 }, new AbortController().signal))
    .resolves.toMatchObject({ list: [{ id: '21', pluginKey: 'report-panel', tenantEnabled: false }], total: 25, platformAdmin: true })
  const [, init] = fetchMock.mock.calls[0]!
  expect(new Headers(init?.headers).get('x-active-tenant')).toBe('18')
  const headers = new Headers(init?.headers)
  expect(headers.get('authorization')).toBe('Bearer employee-token')
  expect(headers.get('x-active-tenant')).toBe('18')
})

it('拒绝无效的清单数据且不把错误响应显示为空列表', async () => {
  mockResponse({ list: [{}], total: 1, platform_admin: true })
  await expect(listWorkbenchPlugins({ keyword: '', page: 1 }, new AbortController().signal)).rejects.toThrow()
})

it('创建插件保留 JSON 类型和完整字段并读取后台生成的标识', async () => {
  const mock = mockResponse({ ...PLUGIN, id: 21 })
  await expect(createWorkbenchPlugin(pluginInputFromDraft(DRAFT), new AbortController().signal)).resolves.toBe('21')
  expect(new Headers(mock.mock.calls[0]?.[1]?.headers).get('content-type')).toBe('application/json')
  expect(JSON.parse(mock.mock.calls[0]?.[1]?.body as string)).toMatchObject({ plugin_key: 'report-panel', owner_tenant_id: 18 })
})

it('插件与版本编辑发送全部可编辑字段包括 false 和空字符串', async () => {
  const mock = mockResponse({})
  await updateWorkbenchPlugin('21', { name: '报表', scope: 'tenant', description: '', category: '', icon: '',
    published: false, mandatory: false, platformShared: false }, new AbortController().signal)
  expect(JSON.parse(mock.mock.calls[0]?.[1]?.body as string))
    .toEqual({ name: '报表', scope: 'tenant', description: '', category: '', icon: '', published: false,
      mandatory: false, platform_shared: false })
  await updateWorkbenchPluginVersion('21', '31', { version: '1.0.0', workbenchVersionRange: '', releaseNotes: '',
    published: false, recommended: false }, new AbortController().signal)
  expect(JSON.parse(mock.mock.calls[1]?.[1]?.body as string))
    .toEqual({ workbench_version_range: '', release_notes: '', published: false, is_recommended: false })
})

it('版本上传发送 ZIP 与元数据并交给浏览器设置 multipart 边界', async () => {
  const mock = mockResponse({ id: 31 })
  await expect(uploadWorkbenchPluginVersion('21', { file: DRAFT.file!, version: '1.2.0',
    workbenchVersionRange: '>=1.0.0', releaseNotes: '首次发布' }, new AbortController().signal)).resolves.toBe('31')
  const [url, init] = mock.mock.calls[0]!
  expect(url).toBe('/yuanshu-skills/workbench-plugins/21/versions')
  const body = init?.body as FormData
  expect(body.get('file')).toBeInstanceOf(File)
  expect(body.get('version')).toBe('1.2.0')
  expect(body.get('workbench_version_range')).toBe('>=1.0.0')
  expect(new Headers(init?.headers).get('content-type')).toBeNull()
})

it('本机插件打包请求提交包名并读取 ZIP 文件名，失败时携带宿主错误信息', async () => {
  localStorage.setItem('workbench-client-token', 'employee-token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const mock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('zip-bytes', {
    status: 200, headers: { 'content-type': 'application/zip', 'content-disposition': 'attachment; filename="local-report-1.2.0.zip"' },
  }))
  vi.stubGlobal('fetch', mock)
  const file = await packageLocalPlugin('@deepseek-ai/dsh-local-report', new AbortController().signal)
  expect(file.name).toBe('local-report-1.2.0.zip')
  expect(file.type).toBe('application/zip')
  const [url, init] = mock.mock.calls[0]!
  expect(url).toBe('/yuanshu-skills/workbench-plugins/local-package')
  expect(init?.method).toBe('POST')
  expect(JSON.parse(init?.body as string)).toEqual({ name: '@deepseek-ai/dsh-local-report' })
  expect(new Headers(init?.headers).get('authorization')).toBe('Bearer employee-token')
  mock.mockResolvedValueOnce(Response.json({ error: '本机没有找到该插件包' }, { status: 404 }))
  await expect(packageLocalPlugin('@deepseek-ai/dsh-missing', new AbortController().signal))
    .rejects.toMatchObject({ message: '本机没有找到该插件包', status: 404 })
})

it('读取租户下拉选项时过滤停用租户，无平台权限时回退到员工可访问租户', async () => {
  localStorage.setItem('workbench-client-token', 'employee-token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const mock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/tenants')) {
      return Response.json({ code: 200, data: { list: [
        { id: 3, name: '少仕科技', code: 'shaoshi', status: 'active' },
        { id: 18, name: '航宇智造', code: 'hangyu' },
        { id: 9, name: '停用租户', code: 'disabled', status: 'disabled' },
      ], total: 3 } })
    }
    return Response.json({ code: 200, data: { list: [{ id: 18, name: '航宇智造', code: 'hangyu' }], current: 18 } })
  })
  vi.stubGlobal('fetch', mock)
  await expect(listTenantOptions(new AbortController().signal)).resolves.toEqual([
    { id: '3', name: '少仕科技', code: 'shaoshi' },
    { id: '18', name: '航宇智造', code: 'hangyu' },
  ])
  expect(mock.mock.calls[0]?.[0]).toBe('/yuanshu-skills/tenants?page=1&page_size=100')

  mock.mockImplementation(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/tenants')) return Response.json({ code: 403 }, { status: 403 })
    return Response.json({ code: 200, data: { list: [{ id: 18, name: '航宇智造', code: 'hangyu' }], current: 18 } })
  })
  await expect(listTenantOptions(new AbortController().signal)).resolves.toEqual([{ id: '18', name: '航宇智造', code: 'hangyu' }])
  expect(mock.mock.calls.map(call => call[0])).toContain('/yuanshu-skills/user-tenants')
})

it('后台拒绝时保留服务端返回的具体原因', async () => {
  localStorage.setItem('workbench-client-token', 'employee-token')
  localStorage.setItem('yuanshu-active-tenant', '3')
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 403, message: '只能创建当前租户的插件' }, { status: 403 })))
  await expect(createWorkbenchPlugin(pluginInputFromDraft(DRAFT), new AbortController().signal))
    .rejects.toMatchObject({ status: 403, message: '只能创建当前租户的插件' })
})

it('缺失登录和后台拒绝权限时停止写入', async () => {
  const mock = mockResponse({}, 403)
  await expect(createWorkbenchPlugin(pluginInputFromDraft(DRAFT), new AbortController().signal)).rejects.toMatchObject({ status: 403 })
  localStorage.clear()
  await expect(createWorkbenchPlugin(pluginInputFromDraft(DRAFT), new AbortController().signal)).rejects.toMatchObject({ status: 401 })
  expect(mock).toHaveBeenCalledTimes(1)
})

it('读取启用角色选项并保存插件角色授权', async () => {
  localStorage.setItem('workbench-client-token', 'employee-token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const mock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith('/yuanshu-skills/roles/all')) {
      return Response.json({ code: 200, data: [
        { id: 51, name: '管理员', code: 'admin', status: 1 },
        { id: 52, name: '停用角色', code: 'off', status: 0 },
      ] })
    }
    return Response.json({ code: 200, data: {} })
  })
  vi.stubGlobal('fetch', mock)
  await expect(listRoleOptions('3', new AbortController().signal)).resolves.toEqual([
    { id: '51', name: '管理员', code: 'admin', active: true },
  ])
  expect(mock.mock.calls[0]?.[0]).toBe('/yuanshu-skills/roles/all?status=1')
  expect(new Headers(mock.mock.calls[0]?.[1]?.headers).get('x-active-tenant')).toBe('3')
  await saveWorkbenchPluginRoles('21', { tenantId: '3', accessMode: 'roles', roleIds: ['51', '52'] },
    new AbortController().signal)
  const [url, init] = mock.mock.calls[1]!
  expect(url).toBe('/yuanshu-skills/workbench-plugins/21/roles')
  expect(init?.method).toBe('PUT')
  expect(new Headers(init?.headers).get('x-active-tenant')).toBe('3')
  expect(JSON.parse(init?.body as string)).toEqual({ tenant_id: 3, access_mode: 'roles', role_ids: [51, 52] })
  await saveWorkbenchPluginRoles('21', { tenantId: undefined, accessMode: 'all', roleIds: [] },
    new AbortController().signal)
  expect(JSON.parse(mock.mock.calls[2]?.[1]?.body as string)).toEqual({ access_mode: 'all', role_ids: [] })
  expect(new Headers(mock.mock.calls[2]?.[1]?.headers).get('x-active-tenant')).toBe('18')
})

it('上传失败后记录已创建插件且重试复用记录', async () => {
  const mock = mockResponse({ id: 21 })
  mock.mockResolvedValueOnce(Response.json({ code: 200, data: { id: 21 } }))
    .mockResolvedValueOnce(Response.json({ code: 200, data: {} }))
    .mockResolvedValueOnce(Response.json({ code: 503 }, { status: 503 }))
  const created = vi.fn()
  await expect(executePluginOperation({ kind: 'create' }, DRAFT, created, new AbortController().signal)).rejects.toMatchObject({ status: 503 })
  expect(created).toHaveBeenCalledWith('21')
  await executePluginOperation({ kind: 'create', createdId: '21' }, DRAFT, created, new AbortController().signal)
  expect(mock.mock.calls.map(call => call[0])).toEqual(['/yuanshu-skills/workbench-plugins',
    '/yuanshu-skills/workbench-plugins/21/roles', '/yuanshu-skills/workbench-plugins/21/versions',
    '/yuanshu-skills/workbench-plugins/21', '/yuanshu-skills/workbench-plugins/21/roles',
    '/yuanshu-skills/workbench-plugins/21/versions'])
})

it('版本比对按语义版本排序并选择后台推荐或最新上架版本', () => {
  expect(compareVersions('0.3.0-rc.4', '0.3.0-rc.5')).toBeLessThan(0)
  expect(compareVersions('1.0.0', '1.0.0-rc.1')).toBeGreaterThan(0)
  expect(versionsMismatch('1.0.0', '1.0.0')).toBe(false)
  expect(versionsMismatch('v1.0.0', '1.0.0')).toBe(false)
  expect(versionsMismatch('1.0.0', '2.0.0')).toBe(true)
  expect(versionsMismatch('', '2.0.0')).toBe(false)
  expect(pluginMatchesLocal({ name: '@deepseek-ai/dsh-report', pluginKey: 'dsh-report' }, 'dsh-report')).toBe(true)
  const detail = parsePluginDetail({ plugin: PLUGIN, versions: [
    { id: 31, version: '1.0.0', filename: 'a.zip', workbench_version_range: '', release_notes: '',
      published: true, is_recommended: false },
    { id: 32, version: '2.0.0', filename: 'b.zip', workbench_version_range: '', release_notes: '',
      published: true, is_recommended: true },
    { id: 33, version: '3.0.0', filename: 'c.zip', workbench_version_range: '', release_notes: '',
      published: false, is_recommended: false },
  ] })
  expect(backendPluginVersion(detail.versions)?.id).toBe('32')
})

it('插件市场计算本地与后台版本不一致并下载后台版本，失败时回退员工下载接口', async () => {
  localStorage.setItem('workbench-client-token', 'employee-token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const plugin = parsePluginDetail({ plugin: PLUGIN, versions: [
    { id: 31, version: '2.0.0', filename: 'report.zip', workbench_version_range: '', release_notes: '',
      published: true, is_recommended: true },
  ] }).plugin
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url === '/yuanshu-skills/workbench-plugins/21') {
      return Response.json({ data: { plugin: PLUGIN, versions: [
        { id: 31, plugin_id: 21, version: '2.0.0', filename: 'report.zip', workbench_version_range: '',
          release_notes: '', published: true, is_recommended: true },
      ] } })
    }
    if (url === '/yuanshu-skills/workbench-plugins/21/versions/31/download') return Response.json({ error: '无权限' }, { status: 403 })
    if (url === '/yuanshu-skills/me/workbench-plugins/21/versions/31/download') {
      return new Response('zip-bytes', { status: 200, headers: { 'content-disposition': 'attachment; filename="report-2.0.0.zip"' } })
    }
    return Response.json({ error: 'not found' }, { status: 404 })
  })
  vi.stubGlobal('fetch', fetchMock)
  const mismatches = await findPluginVersionMismatches([plugin],
    async () => [{ name: '报表插件', version: '1.0.0' }], new AbortController().signal)
  expect(mismatches).toEqual({ '21': { localVersion: '1.0.0', remoteVersion: '2.0.0', remoteVersionId: '31' } })
  const download = await downloadWorkbenchPluginVersion('21', '31', 'report.zip', new AbortController().signal)
  expect(download.name).toBe('report-2.0.0.zip')
  expect(await download.blob.text()).toBe('zip-bytes')
})

it('表单拒绝无效插件标识、无效租户、空包和未上架推荐版本', () => {
  expect(validatePluginDraft({ kind: 'create' }, DRAFT)).toBeUndefined()
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, version: '1.2' })).toContain('严格语义版本号')
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, version: '01.2.3' })).toContain('严格语义版本号')
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, version: '1.2.3-beta.1+build' })).toBeUndefined()
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, pluginKey: 'BAD' })).toContain('插件标识')
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, ownerTenantId: '-1' })).toContain('租户')
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, accessMode: 'roles', roleIds: [] })).toContain('角色')
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, accessMode: 'roles', roleIds: ['51'] })).toBeUndefined()
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, file: new File([], 'empty.zip') })).toContain('不能为空')
  const detail = parsePluginDetail({ plugin: PLUGIN, versions: [{ id: 31, version: '1.0.0', filename: 'report.zip',
    release_notes: '', workbench_version_range: '', published: false, is_recommended: false }] })
  expect(detail.plugin.platformShared).toBe(false)
  expect(detail.plugin.ownerTenantId).toBeUndefined()
  const shared = parsePluginDetail({ plugin: { ...PLUGIN, platform_shared: true, owner_tenant_id: 3 }, versions: [] }).plugin
  expect(shared.platformShared).toBe(true)
  expect(shared.ownerTenantId).toBe('3')
  expect(validatePluginDraft({ kind: 'version', plugin: detail.plugin, version: detail.versions[0]! },
    { ...DRAFT, recommended: true, versionPublished: false })).toContain('上架')
})

it('读取租户挂载插件时携带当前身份和租户，未登录或接口失败返回空清单', async () => {
  await expect(fetchTenantPlugins()).resolves.toEqual([])
  localStorage.setItem('workbench-client-token', 'employee-token')
  localStorage.setItem('yuanshu-active-tenant', '3')
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json({ data: { tenant: '3', plugins: [
    { id: 'dsh-yuanshu-human-center', name: '@deepseek-ai/dsh-yuanshu-human-center', version: '0.4.0-rc.1',
      description: '元枢人力工作台独立插件', enabled: true },
    { id: 'invalid', name: '', version: '1.0.0', description: '', enabled: true },
  ], available: [] } }))
  vi.stubGlobal('fetch', fetchMock)
  await expect(fetchTenantPlugins()).resolves.toEqual([
    { name: '@deepseek-ai/dsh-yuanshu-human-center', version: '0.4.0-rc.1',
      description: '元枢人力工作台独立插件', enabled: true },
  ])
  const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers)
  expect(headers.get('authorization')).toBe('Bearer employee-token')
  expect(headers.get('x-active-tenant')).toBe('3')
  fetchMock.mockRejectedValueOnce(new Error('offline'))
  await expect(fetchTenantPlugins()).resolves.toEqual([])
  fetchMock.mockResolvedValueOnce(Response.json({ error: 'forbidden' }, { status: 403 }))
  await expect(fetchTenantPlugins()).resolves.toEqual([])
})
