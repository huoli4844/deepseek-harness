/** 元枢工作台插件管理的数据层：通过宿主同源代理调用后台 REST API。 */
import type { PluginDetail, PluginFields, PluginList, PluginQuery, PluginRoleInput, PluginVersionInput, PluginVersionMismatch,
  RoleOption, TenantOption, VersionFields, WorkbenchPlugin, WorkbenchPluginInput } from './plugin-model.ts'
import { PLUGIN_PAGE_SIZE } from './plugin-model.ts'
import { parsePluginDetail, parsePluginList, pluginField, pluginId } from './plugin-response.ts'
import { backendPluginVersion, pluginMatchesLocal } from './plugin-viewmodel.ts'
import { versionsMismatch } from './version-mismatch.ts'

const BASE = '/yuanshu-skills/workbench-plugins'

function requestError(status: number, detail: string): Error & { readonly status: number; readonly kind: string } {
  return Object.assign(new Error(detail || '元枢插件请求失败'), { status, kind: status === 401 ? 'login' : 'failed' })
}

async function responseDetail(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json()
    const detail = pluginField(body, 'message') ?? pluginField(body, 'error')
    return typeof detail === 'string' ? detail.trim() : ''
  } catch (error) {
    // 非 JSON 错误响应时退回状态码对应的通用提示。
    void error
    return ''
  }
}

async function requestPath(url: string, init: RequestInit, signal: AbortSignal, activeTenant?: string): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw Object.assign(new Error('元枢登录已失效'), { status: 401, kind: 'login' })
  const requestHeaders = new Headers(init.headers)
  requestHeaders.set('authorization', 'Bearer ' + token)
  requestHeaders.set('X-Active-Tenant', activeTenant ?? localStorage.getItem('yuanshu-active-tenant') ?? '')
  requestHeaders.set('accept', 'application/json')
  let response: Response
  try {
    response = await fetch(url, { ...init, headers: requestHeaders, signal })
  } catch (cause) {
    throw Object.assign(cause instanceof Error ? cause : new Error('元枢插件请求失败'), { kind: 'failed' })
  }
  if (!response.ok) throw requestError(response.status, await responseDetail(response))
  if (response.status === 204) return undefined
  try { return await response.json() } catch (cause) {
    throw Object.assign(cause instanceof Error ? cause : new Error('元枢插件响应无效'), { kind: 'failed' })
  }
}

async function request(path: string, init: RequestInit, signal: AbortSignal): Promise<unknown> {
  return requestPath(`${BASE}${path}`, init, signal)
}

function dataOf(payload: unknown): unknown {
  return pluginField(payload, 'data')
}

function tenantRows(data: unknown): readonly unknown[] {
  if (Array.isArray(data)) return data
  const list = pluginField(data, 'list')
  return Array.isArray(list) ? list : []
}

function tenantOption(row: unknown): TenantOption | undefined {
  const rawId = pluginField(row, 'id') ?? pluginField(row, 'tenant_id')
  const id = typeof rawId === 'number' && Number.isSafeInteger(rawId) && rawId > 0
    ? String(rawId)
    : typeof rawId === 'string' && /^[1-9]\d*$/u.test(rawId) ? rawId : undefined
  if (id === undefined) return undefined
  const rawStatus = pluginField(row, 'status')
  if (typeof rawStatus === 'string' && rawStatus !== '' && rawStatus !== 'active') return undefined
  const rawName = pluginField(row, 'name') ?? pluginField(row, 'tenant_name')
  const rawCode = pluginField(row, 'code') ?? pluginField(row, 'tenant_code')
  const name = typeof rawName === 'string' && rawName.trim() !== '' ? rawName.trim() : id
  const code = typeof rawCode === 'string' ? rawCode.trim() : ''
  return { id, name, code }
}

function parseTenantOptions(data: unknown): readonly TenantOption[] {
  const options = new Map<string, TenantOption>()
  for (const row of tenantRows(data)) {
    const option = tenantOption(row)
    if (option !== undefined && !options.has(option.id)) options.set(option.id, option)
  }
  return [...options.values()]
}

async function listTenantPages(path: string, signal: AbortSignal): Promise<readonly TenantOption[]> {
  const options = new Map<string, TenantOption>()
  for (let page = 1; page <= 20; page++) {
    const query = new URLSearchParams({ page: String(page), page_size: '100' })
    const data = dataOf(await requestPath(`${path}?${query}`, { method: 'GET' }, signal))
    const rows = tenantRows(data)
    for (const row of rows) {
      const option = tenantOption(row)
      if (option !== undefined && !options.has(option.id)) options.set(option.id, option)
    }
    if (rows.length < 100) break
  }
  return [...options.values()]
}

/** 当前登录租户动态挂载的插件条目；来自宿主租户运行时状态接口。 */
export interface TenantPluginEntry {
  readonly name: string
  readonly version: string
  readonly description: string
  readonly enabled: boolean
}

/**
 * 读取当前登录租户动态挂载的插件清单，供已安装插件页签展示每个业务工作台。
 * 未登录或接口不可用时返回空数组，不影响桌面 profile 的插件列表。
 * @param signal - 取消信号。
 * @returns 当前租户已挂载的插件条目。
 */
export async function fetchTenantPlugins(signal?: AbortSignal): Promise<readonly TenantPluginEntry[]> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant') ?? ''
  if (!token || tenant === '') return []
  try {
    const response = await fetch('/yuanshu-tenant/state', {
      method: 'GET',
      headers: new Headers({
        authorization: `Bearer ${token}`,
        'X-Active-Tenant': tenant,
        accept: 'application/json',
      }),
      ...(signal === undefined ? {} : { signal }),
    })
    if (!response.ok) return []
    const data = pluginField(await response.json(), 'data')
    const rows = pluginField(data, 'plugins')
    if (!Array.isArray(rows)) return []
    return rows.flatMap((row) => {
      const name = pluginField(row, 'name')
      if (typeof name !== 'string' || name.trim() === '') return []
      const version = pluginField(row, 'version')
      const description = pluginField(row, 'description')
      const enabled = pluginField(row, 'enabled')
      return [{
        name: name.trim(),
        version: typeof version === 'string' ? version.trim() : '',
        description: typeof description === 'string' ? description : '',
        enabled: enabled !== false,
      }]
    })
  } catch (_tenantUnavailable) {
    // 租户状态接口不可用时仍展示桌面 profile 已安装插件。
    return []
  }
}

/**
 * 读取插件归属租户选项。平台管理接口无权限时回退到当前员工可访问的租户列表。
 * @param signal - 取消信号。
 * @returns 可选择的租户列表。
 */
export async function listTenantOptions(signal: AbortSignal): Promise<readonly TenantOption[]> {
  try {
    return await listTenantPages('/yuanshu-skills/tenants', signal)
  } catch (cause) {
    const status: unknown = typeof cause === 'object' && cause !== null ? Reflect.get(cause, 'status') : undefined
    if (status !== 403 && status !== 404) throw cause
    return parseTenantOptions(dataOf(await requestPath('/yuanshu-skills/user-tenants', { method: 'GET' }, signal)))
  }
}

function roleOption(row: unknown): RoleOption | undefined {
  const rawId = pluginField(row, 'id')
  const id = typeof rawId === 'number' && Number.isSafeInteger(rawId) && rawId > 0
    ? String(rawId)
    : typeof rawId === 'string' && /^[1-9]\d*$/u.test(rawId) ? rawId : undefined
  if (id === undefined) return undefined
  const rawName = pluginField(row, 'name')
  const rawCode = pluginField(row, 'code')
  const name = typeof rawName === 'string' && rawName.trim() !== '' ? rawName.trim() : id
  const code = typeof rawCode === 'string' ? rawCode.trim() : ''
  const rawActive = pluginField(row, 'active')
  const rawStatus = pluginField(row, 'status')
  const active = typeof rawActive === 'boolean' ? rawActive : rawStatus === 1 || rawStatus === '1'
  return { id, name, code, active }
}

/**
 * 读取指定租户的可授权角色列表；只保留启用角色。
 * @param tenantId - 目标租户标识，留空时使用当前活跃租户。
 * @param signal - 取消信号。
 * @returns 可选角色列表。
 */
export async function listRoleOptions(tenantId: string, signal: AbortSignal): Promise<readonly RoleOption[]> {
  const tenant = tenantId.trim() !== '' ? tenantId.trim() : localStorage.getItem('yuanshu-active-tenant') ?? ''
  const data = dataOf(await requestPath('/yuanshu-skills/roles/all?status=1', { method: 'GET' }, signal, tenant))
  const options = new Map<string, RoleOption>()
  const rows = Array.isArray(data) ? data : []
  for (const row of rows) {
    const option = roleOption(row)
    if (option !== undefined && option.active && !options.has(option.id)) options.set(option.id, option)
  }
  return [...options.values()]
}

/**
 * 保存插件在指定租户下的角色授权。
 * @param id - 插件标识。
 * @param input - 租户、访问模式与角色标识列表。
 * @param signal - 取消信号。
 */
export async function saveWorkbenchPluginRoles(id: string, input: PluginRoleInput, signal: AbortSignal): Promise<void> {
  const tenant = input.tenantId !== undefined && input.tenantId !== ''
    ? input.tenantId
    : localStorage.getItem('yuanshu-active-tenant') ?? ''
  const body: Record<string, unknown> = {
    access_mode: input.accessMode,
    role_ids: input.roleIds.map(roleId => Number(roleId)),
  }
  if (input.tenantId !== undefined && input.tenantId !== '') body.tenant_id = Number(input.tenantId)
  await requestPath(`${BASE}/${encodeURIComponent(id)}/roles`, {
    method: 'PUT', headers: new Headers({ 'content-type': 'application/json' }), body: JSON.stringify(body),
  }, signal, tenant)
}

/** 读取后台插件分页清单。 */
export async function listWorkbenchPlugins(query: PluginQuery, signal: AbortSignal): Promise<PluginList> {
  const params = new URLSearchParams({ page: String(query.page), page_size: String(PLUGIN_PAGE_SIZE) })
  if (query.keyword.trim() !== '') params.set('keyword', query.keyword.trim())
  return parsePluginList(dataOf(await request(`?${params}`, { method: 'GET' }, signal)))
}

/**
 * 逐页读取完整后台插件清单，供本机插件页签比对版本。
 * @param signal - 取消信号。
 * @returns 合并后的插件清单。
 */
export async function listAllWorkbenchPlugins(signal: AbortSignal): Promise<PluginList> {
  const list: WorkbenchPlugin[] = []
  let total = 0
  let platformAdmin = false
  for (let page = 1; page <= 100; page += 1) {
    const result = await listWorkbenchPlugins({ keyword: '', page }, signal)
    total = result.total
    platformAdmin = result.platformAdmin
    list.push(...result.list)
    if (result.list.length === 0 || list.length >= total) break
  }
  return { list, total: Math.max(total, list.length), platformAdmin }
}

export interface LocalPluginVersionEntry {
  readonly name: string
  readonly version: string
}

/**
 * 计算后台插件列表中与本机版本不一致的条目，用于插件市场卡片提醒。
 * @param plugins - 后台插件清单。
 * @param loadLocal - 读取本机已安装插件版本。
 * @param signal - 取消信号。
 * @returns 以后台插件标识索引的版本不一致信息。
 */
export async function findPluginVersionMismatches(
  plugins: readonly WorkbenchPlugin[],
  loadLocal: () => Promise<readonly LocalPluginVersionEntry[]>,
  signal: AbortSignal,
): Promise<Readonly<Record<string, PluginVersionMismatch>>> {
  const local = await loadLocal().catch(() => [])
  const withVersion = local.filter(entry => entry.version.trim() !== '')
  if (withVersion.length === 0) return {}
  const mismatches: Record<string, PluginVersionMismatch> = {}
  await Promise.all(plugins.map(async (plugin) => {
    const matched = withVersion.find(entry => pluginMatchesLocal(plugin, entry.name))
    if (matched === undefined) return
    const detail = await getWorkbenchPlugin(plugin.id, signal).catch(() => undefined)
    const version = detail === undefined ? undefined : backendPluginVersion(detail.versions)
    if (version === undefined || !versionsMismatch(matched.version, version.version)) return
    mismatches[plugin.id] = {
      localVersion: matched.version.trim(),
      remoteVersion: version.version,
      remoteVersionId: version.id,
    }
  }))
  return mismatches
}

async function downloadResponse(url: string, signal: AbortSignal): Promise<Response> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw Object.assign(new Error('元枢登录已失效'), { status: 401, kind: 'login' })
  return await fetch(url, {
    method: 'GET',
    headers: new Headers({
      authorization: 'Bearer ' + token,
      'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
      accept: 'application/zip',
    }),
    signal,
  })
}

/**
 * 下载后台插件版本 ZIP；优先使用管理下载接口，无权限时回退到当前员工生效插件下载接口。
 * @param pluginId - 后台插件标识。
 * @param versionId - 后台版本标识。
 * @param fallbackName - 响应未给出文件名时使用的默认文件名。
 * @param signal - 取消信号。
 * @returns ZIP 字节与文件名。
 */
export async function downloadWorkbenchPluginVersion(
  pluginId: string, versionId: string, fallbackName: string, signal: AbortSignal,
): Promise<{ readonly blob: Blob; readonly name: string }> {
  const encodedId = encodeURIComponent(pluginId)
  const encodedVersion = encodeURIComponent(versionId)
  const paths = [
    `/yuanshu-skills/workbench-plugins/${encodedId}/versions/${encodedVersion}/download`,
    `/yuanshu-skills/me/workbench-plugins/${encodedId}/versions/${encodedVersion}/download`,
  ]
  let response = await downloadResponse(paths[0] ?? '', signal)
  if ((response.status === 403 || response.status === 404) && paths[1] !== undefined) {
    response = await downloadResponse(paths[1], signal)
  }
  if (!response.ok) {
    const detail = await responseDetail(response)
    throw Object.assign(new Error(detail || '插件版本下载失败'), {
      status: response.status, kind: response.status === 401 ? 'login' : 'failed',
    })
  }
  const disposition = response.headers.get('content-disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/iu.exec(disposition)
  const name = match?.[1] ?? fallbackName
  return { blob: await response.blob(), name }
}

/**
 * 读取宿主打包的本机已安装插件 ZIP，供上传弹窗提交到插件市场。
 * @param name - 宿主插件管理器列出的插件包名。
 * @param signal - 取消信号。
 * @returns 打包生成的 ZIP 文件。
 */
export async function packageLocalPlugin(name: string, signal: AbortSignal): Promise<File> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw Object.assign(new Error('元枢登录已失效'), { status: 401, kind: 'login' })
  const requestHeaders = new Headers({
    authorization: 'Bearer ' + token,
    'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
    'content-type': 'application/json',
  })
  let response: Response
  try {
    response = await fetch(`${BASE}/local-package`, {
      method: 'POST', headers: requestHeaders, body: JSON.stringify({ name }), signal,
    })
  } catch (cause) {
    throw Object.assign(new Error('本机插件打包请求失败'), { kind: 'failed', cause })
  }
  if (!response.ok) {
    const body: unknown = await response.json().catch((error: unknown) => {
      // 打包接口返回非 JSON 时使用通用失败提示。
      void error
      return undefined
    })
    const detail = pluginField(body, 'error')
    const message = typeof detail === 'string' ? detail : ''
    throw Object.assign(new Error(message || '本机插件打包失败'), {
      status: response.status, kind: response.status === 401 ? 'login' : 'failed',
    })
  }
  const blob = await response.blob()
  const disposition = response.headers.get('content-disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/iu.exec(disposition)
  const filename = match?.[1] ?? `${name.replace(/[^a-zA-Z0-9._-]+/gu, '-') || 'plugin'}.zip`
  return new File([blob], filename, { type: 'application/zip' })
}

/** 读取插件详情与版本清单。 */
export async function getWorkbenchPlugin(id: string, signal: AbortSignal): Promise<PluginDetail> {
  return parsePluginDetail(dataOf(await request(`/${encodeURIComponent(id)}`, { method: 'GET' }, signal)))
}

function pluginFieldsBody(input: PluginFields): Record<string, unknown> {
  return { name: input.name, scope: input.scope, category: input.category, description: input.description, icon: input.icon,
    mandatory: input.mandatory, published: input.published, platform_shared: input.platformShared }
}

/** 创建后台插件记录。 */
export async function createWorkbenchPlugin(input: WorkbenchPluginInput, signal: AbortSignal): Promise<string> {
  const body: Record<string, unknown> = { ...pluginFieldsBody(input), plugin_key: input.plugin_key }
  if (input.owner_tenant_id !== undefined) body.owner_tenant_id = input.owner_tenant_id
  const data = dataOf(await request('', {
    method: 'POST', headers: new Headers({ 'content-type': 'application/json' }), body: JSON.stringify(body),
  }, signal))
  return pluginId(data)
}

/** 更新后台插件基本信息，必须发送全部可编辑字段。 */
export async function updateWorkbenchPlugin(id: string, input: PluginFields, signal: AbortSignal): Promise<void> {
  await request(`/${encodeURIComponent(id)}`, {
    method: 'PUT', headers: new Headers({ 'content-type': 'application/json' }),
    body: JSON.stringify(pluginFieldsBody(input)),
  }, signal)
}

/** 删除后台插件记录。 */
export async function deleteWorkbenchPlugin(id: string, signal: AbortSignal): Promise<void> {
  await request(`/${encodeURIComponent(id)}`, { method: 'DELETE' }, signal)
}

/** 设置当前租户对插件的启用状态和版本范围。 */
export async function updatePluginTenantSettings(
  id: string, enabled: boolean, allowedVersionRange: string, signal: AbortSignal,
): Promise<void> {
  await request(`/${encodeURIComponent(id)}/tenant-settings`, {
    method: 'PUT', headers: new Headers({ 'content-type': 'application/json' }),
    body: JSON.stringify({ enabled, allowed_version_range: allowedVersionRange }),
  }, signal)
}

/** 上传插件 ZIP 版本。 */
export async function uploadWorkbenchPluginVersion(id: string, input: PluginVersionInput, signal: AbortSignal): Promise<string> {
  const body = new FormData()
  body.append('file', input.file, input.file.name)
  body.append('version', input.version)
  body.append('workbench_version_range', input.workbenchVersionRange)
  body.append('release_notes', input.releaseNotes)
  const data = dataOf(await request(`/${encodeURIComponent(id)}/versions`, { method: 'POST', body }, signal))
  return pluginId(data)
}

/** 更新版本发布状态、推荐状态和兼容范围。 */
export async function updateWorkbenchPluginVersion(
  id: string, versionId: string, input: VersionFields, signal: AbortSignal,
): Promise<void> {
  await request(`/${encodeURIComponent(id)}/versions/${encodeURIComponent(versionId)}`, {
    method: 'PUT', headers: new Headers({ 'content-type': 'application/json' }),
    body: JSON.stringify({ published: input.published, is_recommended: input.recommended,
      workbench_version_range: input.workbenchVersionRange, release_notes: input.releaseNotes }),
  }, signal)
}

/** 删除插件版本。 */
export async function deleteWorkbenchPluginVersion(id: string, versionId: string, signal: AbortSignal): Promise<void> {
  await request(`/${encodeURIComponent(id)}/versions/${encodeURIComponent(versionId)}`, { method: 'DELETE' }, signal)
}
