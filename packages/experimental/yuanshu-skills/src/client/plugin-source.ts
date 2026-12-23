/** 元枢工作台插件管理的数据层：通过宿主同源代理调用后台 REST API。 */
import type { PluginDetail, PluginFields, PluginList, PluginQuery, PluginVersionInput, VersionFields,
  WorkbenchPluginInput } from './plugin-model.ts'
import { PLUGIN_PAGE_SIZE } from './plugin-model.ts'
import { parsePluginDetail, parsePluginList, pluginField, pluginId } from './plugin-response.ts'

const BASE = '/yuanshu-skills/workbench-plugins'

function errorWithStatus(status: number): Error & { readonly status: number; readonly kind: string } {
  return Object.assign(new Error('元枢插件请求失败'), { status, kind: status === 401 ? 'login' : 'failed' })
}

async function request(path: string, init: RequestInit, signal: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw Object.assign(new Error('元枢登录已失效'), { status: 401, kind: 'login' })
  const requestHeaders = new Headers(init.headers)
  requestHeaders.set('authorization', 'Bearer ' + token)
  requestHeaders.set('X-Active-Tenant', localStorage.getItem('yuanshu-active-tenant') ?? '')
  requestHeaders.set('accept', 'application/json')
  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, { ...init, headers: requestHeaders, signal })
  } catch (cause) {
    throw Object.assign(cause instanceof Error ? cause : new Error('元枢插件请求失败'), { kind: 'failed' })
  }
  if (!response.ok) throw errorWithStatus(response.status)
  if (response.status === 204) return undefined
  try { return await response.json() } catch (cause) {
    throw Object.assign(cause instanceof Error ? cause : new Error('元枢插件响应无效'), { kind: 'failed' })
  }
}

function dataOf(payload: unknown): unknown {
  return pluginField(payload, 'data')
}

/** 读取后台插件分页清单。 */
export async function listWorkbenchPlugins(query: PluginQuery, signal: AbortSignal): Promise<PluginList> {
  const params = new URLSearchParams({ page: String(query.page), page_size: String(PLUGIN_PAGE_SIZE) })
  if (query.keyword.trim() !== '') params.set('keyword', query.keyword.trim())
  return parsePluginList(dataOf(await request(`?${params}`, { method: 'GET' }, signal)))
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

/** 创建后台插件记录。 */
export async function createWorkbenchPlugin(input: WorkbenchPluginInput, signal: AbortSignal): Promise<string> {
  const data = dataOf(await request('', {
    method: 'POST', headers: new Headers({ 'content-type': 'application/json' }), body: JSON.stringify(input),
  }, signal))
  return pluginId(data)
}

/** 更新后台插件基本信息，必须发送全部可编辑字段。 */
export async function updateWorkbenchPlugin(id: string, input: PluginFields, signal: AbortSignal): Promise<void> {
  await request(`/${encodeURIComponent(id)}`, {
    method: 'PUT', headers: new Headers({ 'content-type': 'application/json' }), body: JSON.stringify(input),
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
