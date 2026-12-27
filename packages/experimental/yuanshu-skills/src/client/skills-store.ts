/** 元枢市场数据层：同源代理请求与响应归一化，不依赖 React。 */
import { TextSearchIndex, type SearchKeys } from '@deepseek-ai/dsh-util-text-search'
import { getWorkbenchPlugin, listAllWorkbenchPlugins } from './plugin-source.ts'
import { backendPluginVersion, pluginMatchesLocal } from './plugin-viewmodel.ts'

/** 市场卡片页签：技能与智能体走后台目录，已安装条目不区分来源，统一来自本机注入或本机目录。 */
export type MarketSection = 'skills' | 'agents' | 'localSkills' | 'localAgents' | 'localPlugins'

/** 市场全部页签：额外包含由插件管理视图直接承载的后台插件市场。 */
export type MarketTab = MarketSection | 'plugins'

/** 卡片条目类型。 */
export type MarketItemKind = 'skill' | 'agent' | 'plugin'

/** 一张市场卡片的展示字段，原始对象保留给详情弹窗。 */
export interface MarketCard {
  readonly kind: MarketItemKind
  readonly id: string
  readonly name: string
  readonly version: string
  readonly status: string
  readonly description: string
  readonly updatedAt: string
  /** 能力标签，最多四个，来自后台 tags/categories/keywords 字段。 */
  readonly tags: readonly string[]
  /** 本机是否已安装：技能按名称匹配本机技能目录，智能体按编码匹配本机包，插件来自本机清单恒为已安装。 */
  readonly installed: boolean
  /** 是否为本机条目：「本机」页签展示本机技能、本机智能体与本机插件，卡片动作是上传而不是下载。 */
  readonly local: boolean
  /** 仅插件携带：本机启用状态。 */
  readonly enabled: boolean | undefined
  /** 本机已安装版本；未知时为空字符串。 */
  readonly localVersion: string
  /** 元枢后台版本；未知时为空字符串。 */
  readonly remoteVersion: string
  /** 仅插件：后台插件标识与版本标识，用于版本不一致时上传或下载。 */
  readonly remotePluginId?: string | undefined
  readonly remoteVersionId?: string | undefined
  readonly raw: unknown
}

/** 注入的市场插件条目：来自宿主插件管理器清单。 */
export interface PluginEntry {
  readonly name: string
  readonly version: string
  readonly description: string
  readonly enabled: boolean
}

/** 请求错误类别：401 映射为登录提示，其余归为加载失败。 */
export type SkillsErrorKind = 'login' | 'failed'

/** 工作台同源前缀：本机技能目录与智能体包的宿主代理。 */
const WORKBENCH = '/yuanshu-workbench'

function field(value: unknown, key: string): unknown {
  if (typeof value !== 'object' || value === null || !Object.hasOwn(value, key)) return undefined
  return Reflect.get(value, key) as unknown
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function identifier(value: unknown): string {
  if (typeof value === 'string') return value
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : ''
}

/** 从 `{code,message,data}` 中取业务数据；缺省时退回整个响应体。 */
function payloadOf(value: unknown): unknown {
  return field(value, 'data') ?? value
}

/** 依次尝试 list、items 与直接数组，兼容后台不同列表包装。 */
function listOf(value: unknown): readonly unknown[] {
  const data = payloadOf(value)
  if (Array.isArray(data)) return data
  for (const key of ['list', 'items', 'rows']) {
    const list = field(data, key)
    if (Array.isArray(list)) return list
  }
  return []
}

/** 读取能力标签：兼容 tags/categories/keywords 的数组或分隔字符串，条目可为字符串或 `{name|tag}` 对象。 */
function tagsOf(value: unknown): readonly string[] {
  for (const key of ['tags', 'categories', 'keywords', 'capabilities']) {
    const raw = field(value, key)
    const list = Array.isArray(raw) ? raw
      : typeof raw === 'string' && raw.trim() !== '' ? raw.split(/[,，、;；]/u) : []
    const tags = list.map(item => text(item) || text(field(item, 'name')) || text(field(item, 'tag')))
      .map(tag => tag.trim()).filter(tag => tag !== '')
    if (tags.length > 0) return tags.slice(0, 4)
  }
  return []
}

/** 把元枢后台技能清单响应归一化为展示行。 */
export function rowsFromPayload(value: unknown): readonly SkillRow[] {
  return listOf(value).map(parseSkill)
}

/** 元枢后台技能清单中的一行。 */
export interface SkillRow {
  readonly id: string
  readonly name: string
  readonly version: string
  readonly status: string
  readonly description: string
  readonly updatedAt: string
  readonly tags: readonly string[]
  readonly raw: unknown
}

function parseSkill(value: unknown): SkillRow {
  const nameKeys = ['name', 'title', 'skill_name', 'package_name', 'slug']
  const versionKeys = ['version', 'latest_version', 'revision', 'release_version']
  const statusKeys = ['status', 'state', 'publish_status']
  const updatedKeys = ['updated_at', 'updatedAt', 'created_at', 'published_at']
  const first = (keys: readonly string[]): string => {
    for (const key of keys) {
      const candidate = text(field(value, key))
      if (candidate !== '') return candidate
    }
    return ''
  }
  return {
    id: identifier(field(value, 'id')) || first(['slug', 'name', 'title']),
    name: first(nameKeys),
    version: first(versionKeys),
    status: first(statusKeys),
    description: first(['description', 'summary', 'intro']),
    updatedAt: first(updatedKeys),
    tags: tagsOf(value),
    raw: value,
  }
}

/** 后台智能体包摘要，与工作台智能体代理的归一化字段对齐。 */
export interface AgentRow {
  readonly code: string
  readonly name: string
  readonly description: string
  readonly version: string
  readonly status: string
  readonly tags: readonly string[]
  readonly raw: unknown
}

/** 解析后台智能体摘要：优先 latest_version，其次第一个已发布版本。 */
export function agentsFromPayload(value: unknown): readonly AgentRow[] {
  return listOf(value).flatMap((item) => {
    const code = text(field(item, 'code'))
    if (code === '') return []
    const latest = text(field(item, 'latestVersion')) || text(field(item, 'latest_version'))
    const extra = { description: text(field(item, 'description')), status: text(field(item, 'status')),
      tags: tagsOf(item), raw: item }
    if (latest === '') {
      const versions = field(item, 'versions')
      for (const candidate of Array.isArray(versions) ? versions : []) {
        // 版本元素兼容字符串与 `{ version }` 对象两种包装。
        const version = text(candidate) || text(field(candidate, 'version'))
        if (version !== '') return [{ code, name: text(field(item, 'name')) || code, version, ...extra }]
      }
      return []
    }
    return [{ code, name: text(field(item, 'name')) || code, version: latest, ...extra }]
  })
}

/** 读取员工令牌与当前租户，缺失令牌时直接报登录类别。 */
function headers(accept: string): Headers {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw Object.assign(new Error('YuanShu login required'), { status: 401, kind: 'login' satisfies SkillsErrorKind })
  return new Headers({
    authorization: `Bearer ${token}`,
    'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
    accept,
  })
}

/** 请求错误类别。 */
export function requestErrorKind(error: unknown): SkillsErrorKind {
  return typeof error === 'object' && error !== null && Reflect.get(error, 'kind') === 'login' ? 'login' : 'failed'
}

function failed(error: unknown): Error {
  return Object.assign(error instanceof Error ? error : new Error('YuanShu market request failed'),
    { kind: 'failed' satisfies SkillsErrorKind })
}

/** 同源请求：成功返回响应体，失败按状态分类。 */
async function request(base: string, path: string, init: RequestInit, signal: AbortSignal,
  accept = 'application/json'): Promise<unknown> {
  const requestHeaders = headers(accept)
  let response: Response
  try {
    response = await fetch(`${base}${path}`, { ...init, headers: requestHeaders, signal })
  } catch (cause) {
    throw failed(cause)
  }
  if (!response.ok) {
    throw Object.assign(new Error('YuanShu market request failed'), {
      status: response.status,
      kind: response.status === 401 ? 'login' satisfies SkillsErrorKind : 'failed' satisfies SkillsErrorKind,
    })
  }
  return response.json().catch((cause: unknown) => { throw failed(cause) })
}

/** 同源 GET 请求的便捷包装。 */
function getJson(base: string, path: string, signal: AbortSignal): Promise<unknown> {
  return request(base, path, { method: 'GET' }, signal)
}

/** 读取元枢后台技能清单。 */
export async function fetchSkills(signal: AbortSignal): Promise<readonly SkillRow[]> {
  return rowsFromPayload(await getJson('/yuanshu-skills', '/skills', signal))
}

/** 本机技能目录条目：名称、说明与可选的 SKILL.md 版本。 */
export interface LocalSkillRow {
  readonly name: string
  readonly description: string
  readonly version: string
}

/** 读取本机用户技能目录条目；兼容旧版字符串数组与对象元数据。 */
export async function fetchLocalSkills(signal: AbortSignal): Promise<readonly LocalSkillRow[]> {
  const body = await getJson(WORKBENCH, '/skill-store/local', signal)
  const data = payloadOf(body)
  if (!Array.isArray(data)) return []
  return data.flatMap((item) => {
    if (typeof item === 'string') return item === '' ? [] : [{ name: item, description: '', version: '' }]
    const name = text(field(item, 'name'))
    return name === '' ? [] : [{ name, description: text(field(item, 'description')), version: text(field(item, 'version')) }]
  })
}

/** 读取本机用户技能目录中已安装的技能名称。 */
export async function fetchInstalledSkillNames(signal: AbortSignal): Promise<readonly string[]> {
  return (await fetchLocalSkills(signal)).map(row => row.name)
}

/** 工作台随包分发的内置技能条目，来自宿主 bundled 端点。 */
export interface BundledSkillRow {
  readonly name: string
  readonly description: string
  readonly version: string
}

/** 读取工作台随包分发的内置技能清单。 */
export async function fetchBundledSkills(signal: AbortSignal): Promise<readonly BundledSkillRow[]> {
  const body = await getJson(WORKBENCH, '/skill-store/bundled', signal)
  return listOf(body).flatMap((item) => {
    const name = text(field(item, 'name'))
    return name === '' ? [] : [{
      name, description: text(field(item, 'description')), version: text(field(item, 'version')),
    }]
  })
}

/** 读取后台智能体包目录。 */
export async function fetchAgents(signal: AbortSignal): Promise<readonly AgentRow[]> {
  return agentsFromPayload(await getJson(WORKBENCH, '/agent-store', signal))
}

/** 本机独立管理的智能体包摘要。 */
export interface LocalAgentRow {
  readonly code: string
  readonly name: string
  readonly version: string
}

/** 读取本机智能体包目录，用于标注市场智能体是否已安装。 */
export async function fetchLocalAgents(signal: AbortSignal): Promise<readonly LocalAgentRow[]> {
  const body = await getJson(WORKBENCH, '/agent-store/local', signal)
  return listOf(body).flatMap((item) => {
    const code = text(field(item, 'code'))
    const version = text(field(item, 'version'))
    return code === '' || version === '' ? [] : [{ code, name: text(field(item, 'name')) || code, version }]
  })
}

/** 注入的插件清单读取器：由客户端入口经宿主插件管理器实现。 */
export type PluginsLoader = () => Promise<readonly PluginEntry[]>

/** 注入的本机智能体预设条目：来自宿主智能体预设注册表。 */
export interface AgentPresetEntry {
  readonly id: string
  readonly name: string
  readonly description: string
}

/** 注入的本机智能体预设读取器：由客户端入口经宿主注册表实现。 */
export type AgentPresetsLoader = () => Promise<readonly AgentPresetEntry[]>

/** 页签数据依赖：注入的插件与本机智能体预设读取器。 */
export interface MarketDependencies {
  readonly loadPlugins: PluginsLoader
  readonly loadAgentPresets: AgentPresetsLoader
}

/** 市场卡片参与搜索的文本：名称、标识与版本走模糊匹配，描述与标签走连续子串匹配。 */
function cardSearchKeys(card: MarketCard): SearchKeys {
  return {
    fuzzy: [card.name, card.id, card.version],
    substring: [card.description, ...card.tags],
  }
}

/**
 * 按搜索词过滤市场卡片，空查询返回原列表。
 * @param cards - 待过滤卡片。
 * @param query - 用户输入的搜索词。
 * @returns 匹配的卡片；有搜索词时按匹配程度排序。
 */
export function searchMarketCards(cards: readonly MarketCard[], query: string): readonly MarketCard[] {
  if (query.trim() === '') return cards
  return new TextSearchIndex(cards, cardSearchKeys).search(query)
}

/** 按页签组装市场卡片：技能与智能体带本机安装比对，已安装插件直接来自本机清单，已安装技能与已安装智能体分页签合并各自来源并按名称去重。 */
export async function fetchMarketCards(section: MarketSection, deps: MarketDependencies,
  signal: AbortSignal): Promise<readonly MarketCard[]> {
  if (section === 'localPlugins') {
    const entries = await deps.loadPlugins()
    const backend = await listAllWorkbenchPlugins(signal).catch(() => undefined)
    const remoteByEntry = new Map<string, { readonly pluginId: string; readonly version: string; readonly versionId: string }>()
    if (backend !== undefined) {
      await Promise.all(entries.map(async (entry) => {
        if (entry.version.trim() === '') return
        const plugin = backend.list.find(candidate => pluginMatchesLocal(candidate, entry.name))
        if (plugin === undefined) return
        const detail = await getWorkbenchPlugin(plugin.id, signal).catch(() => undefined)
        const version = detail === undefined ? undefined : backendPluginVersion(detail.versions)
        if (version !== undefined) {
          remoteByEntry.set(entry.name, { pluginId: plugin.id, version: version.version, versionId: version.id })
        }
      }))
    }
    return entries.map((entry) => {
      const remote = remoteByEntry.get(entry.name)
      return {
        kind: 'plugin' as const, id: entry.name, name: entry.name, version: entry.version,
        status: '', description: entry.description, updatedAt: '', tags: [],
        installed: true, local: true, enabled: entry.enabled,
        localVersion: entry.version, remoteVersion: remote?.version ?? '',
        ...(remote === undefined ? {} : { remotePluginId: remote.pluginId, remoteVersionId: remote.versionId }),
        raw: entry,
      }
    })
  }
  if (section === 'localSkills') {
    const [bundled, userSkills, remoteSkills] = await Promise.all([
      fetchBundledSkills(signal).catch(() => []), fetchLocalSkills(signal).catch(() => []),
      fetchSkills(signal).catch(() => []),
    ])
    const remoteVersions = new Map<string, string>()
    for (const skill of remoteSkills) {
      if (skill.version === '') continue
      remoteVersions.set(skill.name, skill.version)
      remoteVersions.set(skill.id, skill.version)
    }
    const seen = new Set<string>()
    return [...bundled.map(entry => ({ kind: 'skill' as const, id: entry.name, name: entry.name,
      version: entry.version, status: '', description: entry.description, updatedAt: '', tags: [], installed: true,
      local: true, enabled: undefined, localVersion: entry.version,
      remoteVersion: remoteVersions.get(entry.name) ?? '', raw: entry })),
    ...userSkills.map(skill => ({ kind: 'skill' as const,
      id: skill.name, name: skill.name, version: skill.version, status: '', description: skill.description,
      updatedAt: '', tags: [], installed: true, local: true, enabled: undefined,
      localVersion: skill.version, remoteVersion: remoteVersions.get(skill.name) ?? '', raw: skill }))]
      .filter(card => !seen.has(card.name) && seen.add(card.name))
  }
  if (section === 'localAgents') {
    const [localAgents, presets, remoteAgents] = await Promise.all([
      fetchLocalAgents(signal).catch(() => []), deps.loadAgentPresets().catch(() => []), fetchAgents(signal).catch(() => []),
    ])
    const remoteByCode = new Map(remoteAgents.map(agent => [agent.code, agent.version]))
    const seen = new Set<string>()
    return [...presets.map(preset => ({ kind: 'agent' as const, id: preset.id, name: preset.name,
      version: '', status: '', description: preset.description, updatedAt: '', tags: [], installed: true,
      local: true, enabled: undefined, localVersion: '', remoteVersion: remoteByCode.get(preset.id) ?? '', raw: preset })),
    ...localAgents.map(agent => ({ kind: 'agent' as const,
      id: agent.code, name: agent.name, version: agent.version, status: '', description: '', updatedAt: '',
      tags: [], installed: true, local: true, enabled: undefined,
      localVersion: agent.version, remoteVersion: remoteByCode.get(agent.code) ?? '', raw: agent }))]
      .filter(card => !seen.has(card.name) && seen.add(card.name))
  }
  if (section === 'agents') {
    const [agents, local] = await Promise.all([fetchAgents(signal), fetchLocalAgents(signal).catch(() => [])])
    const localVersions = new Map(local.map(entry => [entry.code, entry.version]))
    return agents.map(agent => ({
      kind: 'agent' as const, id: agent.code, name: agent.name, version: agent.version, status: agent.status,
      description: agent.description, updatedAt: '', tags: agent.tags,
      installed: localVersions.has(agent.code), local: false, enabled: undefined,
      localVersion: localVersions.get(agent.code) ?? '', remoteVersion: agent.version, raw: agent.raw,
    }))
  }
  const [skills, localSkills, bundled] = await Promise.all([
    fetchSkills(signal), fetchLocalSkills(signal).catch(() => []), fetchBundledSkills(signal).catch(() => []),
  ])
  const localVersions = new Map<string, string>()
  for (const row of [...localSkills, ...bundled]) {
    if (row.version !== '') localVersions.set(row.name, row.version)
  }
  const names = new Set([...localSkills.map(row => row.name), ...bundled.map(entry => entry.name)])
  return skills.map(skill => ({
    kind: 'skill' as const, id: skill.id, name: skill.name, version: skill.version, status: skill.status,
    description: skill.description, updatedAt: skill.updatedAt, tags: skill.tags,
    installed: names.has(skill.name) || names.has(skill.id), local: false, enabled: undefined,
    localVersion: localVersions.get(skill.name) ?? localVersions.get(skill.id) ?? '',
    remoteVersion: skill.version, raw: skill.raw,
  }))
}

/** 上传本机技能目录到元枢后台，其他员工即可从市场下载。 */
export async function uploadLocalSkill(name: string, signal: AbortSignal): Promise<void> {
  await request(WORKBENCH, '/skill-store/local/upload', {
    method: 'POST',
    headers: new Headers({ 'content-type': 'application/json' }),
    body: JSON.stringify({ name }),
  }, signal)
}

/** 打包本机智能体并上传到元枢后台。 */
export async function uploadLocalAgent(code: string, signal: AbortSignal): Promise<void> {
  await request(WORKBENCH, `/agent-store/local/${encodeURIComponent(code)}`, { method: 'POST' }, signal)
}

/** 安装技能来源；后台字段以实测为准，这里传 source 与 ref。 */
export async function installFromSource(source: string, ref: string, signal: AbortSignal): Promise<void> {
  await request('/yuanshu-skills', '/skills/install-from-source', {
    method: 'POST',
    headers: new Headers({ 'content-type': 'application/json' }),
    body: JSON.stringify(ref === '' ? { source } : { source, ref }),
  }, signal)
}

/** 以原始文件流导入技能包，保留浏览器生成的 multipart 边界。 */
export async function importPackage(file: File, signal: AbortSignal): Promise<void> {
  const body = new FormData()
  body.append('file', file, file.name)
  await request('/yuanshu-skills', '/skills/import-package', { method: 'POST', body }, signal)
}

/** 下载技能包，返回字节与文件名。 */
export async function downloadPackage(id: string, signal: AbortSignal): Promise<{ readonly blob: Blob; readonly name: string }> {
  const response = await fetch(`/yuanshu-skills/skills/${encodeURIComponent(id)}/export-package`, {
    headers: headers('*/*'), signal,
  }).catch((cause: unknown) => { throw failed(cause) })
  if (!response.ok) {
    throw Object.assign(new Error('YuanShu skills download failed'), {
      status: response.status,
      kind: response.status === 401 ? 'login' satisfies SkillsErrorKind : 'failed' satisfies SkillsErrorKind,
    })
  }
  const disposition = response.headers.get('content-disposition') ?? ''
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/iu.exec(disposition)
  return { blob: await response.blob(), name: match?.[1] ?? `${id}.zip` }
}

/** 下载后台智能体版本包并触发浏览器保存。 */
export async function downloadAgentPackage(code: string, version: string, signal: AbortSignal): Promise<void> {
  const response = await fetch(`${WORKBENCH}/agent-store/${encodeURIComponent(code)}/${encodeURIComponent(version)}/download`, {
    headers: headers('application/zip'), signal,
  }).catch((cause: unknown) => { throw failed(cause) })
  if (!response.ok) {
    throw Object.assign(new Error('YuanShu agent download failed'), {
      status: response.status,
      kind: response.status === 401 ? 'login' satisfies SkillsErrorKind : 'failed' satisfies SkillsErrorKind,
    })
  }
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = `${code}-${version}.zip`
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/** 触发浏览器保存一个 Blob。 */
export function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  URL.revokeObjectURL(url)
}
