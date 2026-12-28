/** 元枢市场后台条目管理数据层：通过宿主同源代理读取技能详情、字典并提交编辑删除请求。 */
import type { AgentUpdatePayload, DictOption, SkillDetail, SkillUpdatePayload } from './catalog-admin-model.ts'

const BASE = '/yuanshu-skills'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function field(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined
}

function text(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : ''
}

function firstText(value: unknown, keys: readonly string[]): string {
  for (const key of keys) {
    const candidate = text(field(value, key))
    if (candidate !== '') return candidate
  }
  return ''
}

function tagText(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (!Array.isArray(value)) return ''
  return value.map((item) => {
    if (typeof item === 'string') return item.trim()
    return text(field(item, 'name')) || text(field(item, 'tag'))
  }).filter(tag => tag !== '').join(', ')
}

function authHeaders(): Headers {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw Object.assign(new Error('元枢登录已失效'), { status: 401, kind: 'login' })
  return new Headers({
    authorization: `Bearer ${token}`,
    'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
    accept: 'application/json',
  })
}

function responseMessage(body: unknown): string {
  const message = field(body, 'message') ?? field(body, 'error')
  return typeof message === 'string' ? message.trim() : ''
}

function requestError(status: number, message: string): Error & { readonly status: number; readonly kind: string } {
  return Object.assign(new Error(message || `元枢市场请求失败（HTTP ${status}）`), {
    status,
    kind: status === 401 ? 'login' : 'failed',
  })
}

async function request(path: string, init: RequestInit, signal: AbortSignal): Promise<unknown> {
  const headers = authHeaders()
  if (init.body !== undefined) headers.set('content-type', 'application/json')
  let response: Response
  try {
    response = await fetch(`${BASE}${path}`, { ...init, headers, signal })
  } catch (cause) {
    throw Object.assign(new Error('元枢市场请求失败'), { status: 0, kind: 'failed', cause })
  }
  const raw = await response.text().catch(() => '')
  let body: unknown
  try { body = raw === '' ? undefined : JSON.parse(raw) } catch (_invalidJson) { body = undefined }
  if (!response.ok) throw requestError(response.status, responseMessage(body))
  const code = field(body, 'code')
  if (typeof code === 'number' && code >= 400) throw requestError(code, responseMessage(body))
  return body
}

function parseSkillDetail(value: unknown, id: string): SkillDetail {
  const data = field(value, 'data') ?? value
  if (!isRecord(data)) throw new Error('后台技能详情响应无效')
  const displayName = firstText(data, ['display_name', 'displayName', 'name', 'title']) || id
  return {
    id: text(field(data, 'id')) || id,
    name: firstText(data, ['name', 'title']) || displayName,
    displayName,
    description: firstText(data, ['description', 'summary', 'intro']),
    category: text(field(data, 'category')),
    version: firstText(data, ['version', 'latest_version', 'latestVersion']),
    tags: tagText(field(data, 'tags')),
    content: typeof field(data, 'content') === 'string' ? String(field(data, 'content')) : '',
    author: text(field(data, 'author')),
    raw: data,
  }
}

function parseDictOptions(value: unknown): readonly DictOption[] {
  const data = field(value, 'data') ?? value
  if (!Array.isArray(data)) return []
  const options = new Map<string, string>()
  for (const entry of data) {
    const itemValue = text(field(entry, 'value'))
    if (itemValue === '') continue
    const status = field(entry, 'status')
    if (typeof status === 'number' && status !== 1) continue
    const label = text(field(entry, 'label')) || itemValue
    if (!options.has(itemValue)) options.set(itemValue, label)
  }
  return [...options.entries()].map(([value, label]) => ({ value, label }))
}

/**
 * 读取后台技能详情，用于填充编辑表单。
 * @param id - 技能标识。
 * @param signal - 取消信号。
 * @returns 归一化的技能详情。
 */
export async function fetchSkillDetail(id: string, signal: AbortSignal): Promise<SkillDetail> {
  return parseSkillDetail(await request(`/skills/${encodeURIComponent(id)}`, { method: 'GET' }, signal), id)
}

/**
 * 读取后台字典选项，用于技能分类等固定值下拉。
 * @param code - 字典编码。
 * @param signal - 取消信号。
 * @returns 已启用的下拉选项。
 */
export async function listDictOptions(code: string, signal: AbortSignal): Promise<readonly DictOption[]> {
  return parseDictOptions(await request(`/dicts/${encodeURIComponent(code)}`, { method: 'GET' }, signal))
}

/**
 * 更新后台技能字段，只提交页面上发生修改的内容。
 * @param id - 技能标识。
 * @param payload - 待更新字段。
 * @param signal - 取消信号。
 */
export async function updateSkill(id: string, payload: SkillUpdatePayload, signal: AbortSignal): Promise<void> {
  await request(`/skills/${encodeURIComponent(id)}`, {
    method: 'PUT', body: JSON.stringify(payload),
  }, signal)
}

/**
 * 删除后台技能并等待后台成功回执。
 * @param id - 技能标识。
 * @param signal - 取消信号。
 */
export async function deleteSkill(id: string, signal: AbortSignal): Promise<void> {
  await request(`/skills/${encodeURIComponent(id)}?force=true`, { method: 'DELETE' }, signal)
}

/**
 * 保存后台智能体基本信息，后台以智能体编码执行新增或更新。
 * @param payload - 完整保存字段。
 * @param signal - 取消信号。
 */
export async function saveAgent(payload: AgentUpdatePayload, signal: AbortSignal): Promise<void> {
  await request('/agents', { method: 'POST', body: JSON.stringify(payload) }, signal)
}

/**
 * 删除后台智能体并等待后台成功回执。
 * @param code - 智能体编码。
 * @param signal - 取消信号。
 */
export async function deleteAgent(code: string, signal: AbortSignal): Promise<void> {
  await request(`/agents/${encodeURIComponent(code)}`, { method: 'DELETE' }, signal)
}
