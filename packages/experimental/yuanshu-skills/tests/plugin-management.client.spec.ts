// @vitest-environment jsdom
/** 插件管理的认证、分页、完整更新和上传请求。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createWorkbenchPlugin, listWorkbenchPlugins, packageLocalPlugin, updateWorkbenchPlugin,
  updateWorkbenchPluginVersion, uploadWorkbenchPluginVersion } from '../src/client/plugin-source.ts'
import { parsePluginDetail } from '../src/client/plugin-response.ts'
import { pluginInputFromDraft, EMPTY_PLUGIN_DRAFT, validatePluginDraft } from '../src/client/plugin-viewmodel.ts'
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
    category: '办公', description: '生成报表', icon: 'chart', mandatory: true, published: false, owner_tenant_id: 18 })
  expect(pluginInputFromDraft({ ...DRAFT, scope: 'global' })).not.toHaveProperty('owner_tenant_id')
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
  await updateWorkbenchPlugin('21', { name: '报表', description: '', category: '', icon: '', published: false, mandatory: false },
    new AbortController().signal)
  expect(JSON.parse(mock.mock.calls[0]?.[1]?.body as string))
    .toEqual({ name: '报表', description: '', category: '', icon: '', published: false, mandatory: false })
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

it('缺失登录和后台拒绝权限时停止写入', async () => {
  const mock = mockResponse({}, 403)
  await expect(createWorkbenchPlugin(pluginInputFromDraft(DRAFT), new AbortController().signal)).rejects.toMatchObject({ status: 403 })
  localStorage.clear()
  await expect(createWorkbenchPlugin(pluginInputFromDraft(DRAFT), new AbortController().signal)).rejects.toMatchObject({ status: 401 })
  expect(mock).toHaveBeenCalledTimes(1)
})

it('上传失败后记录已创建插件且重试复用记录', async () => {
  const mock = mockResponse({ id: 21 })
  mock.mockResolvedValueOnce(Response.json({ code: 200, data: { id: 21 } }))
    .mockResolvedValueOnce(Response.json({ code: 503 }, { status: 503 }))
  const created = vi.fn()
  await expect(executePluginOperation({ kind: 'create' }, DRAFT, created, new AbortController().signal)).rejects.toMatchObject({ status: 503 })
  expect(created).toHaveBeenCalledWith('21')
  await executePluginOperation({ kind: 'create', createdId: '21' }, DRAFT, created, new AbortController().signal)
  expect(mock.mock.calls.map(call => call[0])).toEqual(['/yuanshu-skills/workbench-plugins',
    '/yuanshu-skills/workbench-plugins/21/versions', '/yuanshu-skills/workbench-plugins/21',
    '/yuanshu-skills/workbench-plugins/21/versions'])
})

it('表单拒绝无效插件标识、无效租户、空包和未上架推荐版本', () => {
  expect(validatePluginDraft({ kind: 'create' }, DRAFT)).toBeUndefined()
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, version: '1.2' })).toContain('严格语义版本号')
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, version: '01.2.3' })).toContain('严格语义版本号')
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, version: '1.2.3-beta.1+build' })).toBeUndefined()
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, pluginKey: 'BAD' })).toContain('插件标识')
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, ownerTenantId: '-1' })).toContain('租户')
  expect(validatePluginDraft({ kind: 'create' }, { ...DRAFT, file: new File([], 'empty.zip') })).toContain('不能为空')
  const detail = parsePluginDetail({ plugin: PLUGIN, versions: [{ id: 31, version: '1.0.0', filename: 'report.zip',
    release_notes: '', workbench_version_range: '', published: false, is_recommended: false }] })
  expect(validatePluginDraft({ kind: 'version', plugin: detail.plugin, version: detail.versions[0]! },
    { ...DRAFT, recommended: true, versionPublished: false })).toContain('上架')
})
