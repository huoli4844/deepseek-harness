/** 后台生效插件清单、ZIP 下载校验与本地缓存。 */
import { createHash } from 'node:crypto'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { dirname, isAbsolute, join, normalize } from 'node:path'
import { unzipSync } from 'fflate'

const MAX_ARCHIVE_BYTES = 128 * 1024 * 1024
const MAX_EXTRACTED_BYTES = 256 * 1024 * 1024
const MAX_FILES = 5000
const SAFE_ENTRY_ID = /[^A-Za-z0-9_-]/gu
const PLUGIN_STATE_VERSION = 1

/** 后台版本条目。 */
export interface EffectivePluginVersion {
  readonly id: number
  readonly version: string
  readonly sha256: string
  readonly size_bytes?: number
}

/** 后台返回的当前员工生效插件。 */
export interface EffectivePlugin {
  readonly id: number
  readonly pluginKey: string
  readonly name: string
  readonly description: string
  readonly versions: readonly EffectivePluginVersion[]
}

/** 已下载并缓存到本地的插件包。 */
export interface CachedPlugin {
  readonly pluginId: number
  readonly pluginKey: string
  readonly versionId: number
  readonly version: string
  readonly packageName: string
  readonly description: string
  readonly dir: string
  readonly entryPath: string
  readonly sha256: string
  readonly entryId: string
}

/** 生效插件清单读取结果。 */
export type EffectivePluginResult =
  | { readonly kind: 'ok'; readonly plugins: readonly EffectivePlugin[] }
  | { readonly kind: 'unavailable' }
  | { readonly kind: 'unauthorized' }

/** 插件同步或解压失败。 */
export class PluginSyncError extends Error {
  constructor(readonly code: 'download-failed' | 'checksum-mismatch' | 'archive-invalid' | 'manifest-invalid', message: string) {
    super(message)
    this.name = 'PluginSyncError'
  }
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function positiveInt(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function parseVersion(value: unknown): EffectivePluginVersion | undefined {
  const record = recordOf(value)
  if (record === undefined) return undefined
  const id = positiveInt(record.id)
  const version = text(record.version)
  if (id === undefined || version === '') return undefined
  const size = typeof record.size_bytes === 'number' && Number.isSafeInteger(record.size_bytes) && record.size_bytes >= 0
    ? record.size_bytes
    : undefined
  return {
    id,
    version,
    sha256: text(record.sha256).toLowerCase(),
    ...(size === undefined ? {} : { size_bytes: size }),
  }
}

function parseEffectivePlugin(value: unknown): EffectivePlugin | undefined {
  const record = recordOf(value)
  if (record === undefined) return undefined
  const id = positiveInt(record.id)
  const pluginKey = text(record.plugin_key)
  const name = text(record.name)
  if (id === undefined || pluginKey === '' || name === '') return undefined
  const rawVersions = Array.isArray(record.versions) ? record.versions : []
  const versions = rawVersions.flatMap((item) => {
    const parsed = parseVersion(item)
    return parsed === undefined ? [] : [parsed]
  })
  return { id, pluginKey, name, description: text(record.description), versions }
}

/**
 * 读取当前员工在当前租户下按角色生效的插件清单。
 * @param api - 元枢 API 基础地址，不含末尾斜杠。
 * @param authorization - Bearer 令牌。
 * @param tenant - 当前租户标识。
 * @param workbenchVersion - 当前工作台版本，用于后台兼容范围筛选。
 * @param signal - 请求超时与取消信号。
 * @param fetchImpl - 可替换的 fetch 实现。
 * @returns 生效结果；网络或服务不可用返回 unavailable，登录失效返回 unauthorized。
 */
export async function fetchEffectivePlugins(
  api: string, authorization: string, tenant: string, workbenchVersion: string,
  signal: AbortSignal, fetchImpl?: typeof fetch,
): Promise<EffectivePluginResult> {
  const url = new URL(`${api}/api/v1/me/workbench-plugins`)
  if (workbenchVersion.trim() !== '') url.searchParams.set('workbench_version', workbenchVersion.trim())
  let response: Response
  try {
    response = await (fetchImpl ?? fetch)(url, {
      method: 'GET',
      headers: { authorization, accept: 'application/json', 'X-Active-Tenant': tenant },
      signal,
    })
  } catch (_networkError) {
    // 网络不可用时由调用方沿用本地缓存或开发目录兜底。
    return { kind: 'unavailable' }
  }
  if (response.status === 401) return { kind: 'unauthorized' }
  if (!response.ok) return { kind: 'unavailable' }
  let body: unknown
  try {
    body = await response.json()
  } catch (_invalidJson) {
    // 非 JSON 响应按后台不可用处理，避免阻断登录。
    return { kind: 'unavailable' }
  }
  const record = recordOf(body)
  const code = record?.code
  if (code !== undefined && code !== 0 && code !== 200) return { kind: 'unavailable' }
  const data = recordOf(record?.data)
  const rows = Array.isArray(data?.list) ? data.list : undefined
  if (rows === undefined) return { kind: 'unavailable' }
  const plugins = rows.flatMap((item) => {
    const parsed = parseEffectivePlugin(item)
    return parsed === undefined ? [] : [parsed]
  })
  return { kind: 'ok', plugins }
}

/** 把插件标识转换为满足加载器条目约束的唯一标识。 */
export function pluginEntryId(pluginKey: string, pluginId: number): string {
  const normalized = pluginKey.replace(SAFE_ENTRY_ID, '-').replace(/^-+|-+$/gu, '').slice(0, 64)
  return normalized === '' ? `yuanshu-plugin-${pluginId}` : normalized
}

function safeRelativeEntry(manifest: Record<string, unknown>): string {
  const exports = recordOf(manifest.exports)
  const rootExport = exports?.['.']
  const exported = typeof rootExport === 'string'
    ? rootExport
    : recordOf(rootExport)?.default
  const main = typeof exported === 'string' ? exported : typeof manifest.main === 'string' ? manifest.main : 'index.js'
  const normalized = normalize(main)
  if (normalized === '' || normalized === '.' || isAbsolute(normalized) || normalized === '..' || normalized.startsWith('../')) {
    throw new PluginSyncError('manifest-invalid', `插件入口路径无效：${main}`)
  }
  return normalized
}

interface CachedManifest {
  readonly packageName: string
  readonly version: string
  readonly description: string
  readonly entryPath: string
}

function readCachedManifest(
  dir: string, plugin: EffectivePlugin,
): CachedManifest | undefined {
  const manifestPath = join(dir, 'package.json')
  if (!existsSync(manifestPath)) return undefined
  let manifest: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const record = recordOf(parsed)
    if (record === undefined) return undefined
    manifest = record
  } catch (_invalidManifest) {
    // 损坏的缓存按未安装处理，触发重新下载。
    return undefined
  }
  const packageName = text(manifest.name)
  const versionText = text(manifest.version)
  if (packageName === '' || versionText === '') return undefined
  try {
    const entryPath = join(dir, safeRelativeEntry(manifest))
    if (!existsSync(entryPath)) return undefined
    return {
      packageName,
      version: versionText,
      description: text(manifest.description) || plugin.description,
      entryPath,
    }
  } catch (_invalidEntry) {
    return undefined
  }
}

function validateArchivePath(name: string): string[] {
  if (name === '' || name.includes('\\') || name.startsWith('/') || /^[A-Za-z]:/u.test(name)) {
    throw new PluginSyncError('archive-invalid', `插件包包含无效路径：${name}`)
  }
  const segments = name.split('/')
  if (segments.some(segment => segment === '' || segment === '.' || segment === '..')) {
    throw new PluginSyncError('archive-invalid', `插件包包含无效路径：${name}`)
  }
  return segments
}

function extractArchive(bytes: Uint8Array, destination: string): void {
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes)
  } catch (error) {
    throw new PluginSyncError('archive-invalid', `插件 ZIP 无法解压：${error instanceof Error ? error.message : String(error)}`)
  }
  const names = Object.keys(files)
  if (names.length === 0 || names.length > MAX_FILES) {
    throw new PluginSyncError('archive-invalid', `插件 ZIP 文件数量无效：${names.length}`)
  }
  let total = 0
  for (const name of names) {
    if (name.endsWith('/')) continue
    const segments = validateArchivePath(name)
    const content = files[name]
    if (content === undefined) continue
    total += content.byteLength
    if (total > MAX_EXTRACTED_BYTES) {
      throw new PluginSyncError('archive-invalid', '插件解压后超过大小限制')
    }
    const filePath = join(destination, ...segments)
    mkdirSync(dirname(filePath), { recursive: true })
    writeFileSync(filePath, content)
  }
}

async function downloadArchive(
  api: string, authorization: string, tenant: string, plugin: EffectivePlugin, version: EffectivePluginVersion,
  workbenchVersion: string, signal: AbortSignal, fetchImpl: typeof fetch,
): Promise<Uint8Array> {
  const url = new URL(`${api}/api/v1/me/workbench-plugins/${String(plugin.id)}/versions/${String(version.id)}/download`)
  if (workbenchVersion.trim() !== '') url.searchParams.set('workbench_version', workbenchVersion.trim())
  let response: Response
  try {
    response = await fetchImpl(url, {
      method: 'GET',
      headers: { authorization, accept: '*/*', 'X-Active-Tenant': tenant },
      signal,
    })
  } catch (error) {
    throw new PluginSyncError('download-failed', `下载插件失败：${error instanceof Error ? error.message : String(error)}`)
  }
  if (!response.ok) {
    throw new PluginSyncError('download-failed', `下载插件失败：HTTP ${String(response.status)}`)
  }
  const declaredLength = Number(response.headers.get('content-length'))
  if (Number.isFinite(declaredLength) && declaredLength > MAX_ARCHIVE_BYTES) {
    throw new PluginSyncError('download-failed', '插件包超过下载大小限制')
  }
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await response.arrayBuffer())
  } catch (error) {
    throw new PluginSyncError('download-failed', `读取插件包失败：${error instanceof Error ? error.message : String(error)}`)
  }
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_ARCHIVE_BYTES) {
    throw new PluginSyncError('download-failed', '插件包大小无效')
  }
  if (version.size_bytes !== undefined && bytes.byteLength !== version.size_bytes) {
    throw new PluginSyncError('checksum-mismatch', '插件包大小与后台记录不一致')
  }
  const digest = createHash('sha256').update(bytes).digest('hex')
  const headerChecksum = response.headers.get('x-checksum-sha256')?.trim().toLowerCase() ?? ''
  if (version.sha256 !== '' && digest !== version.sha256) {
    throw new PluginSyncError('checksum-mismatch', '插件包 SHA-256 与后台记录不一致')
  }
  if (headerChecksum !== '' && digest !== headerChecksum) {
    throw new PluginSyncError('checksum-mismatch', '插件包 SHA-256 与响应校验值不一致')
  }
  return bytes
}

function ensureModulesLink(pluginsDir: string, runtimeModulesDir: string | undefined): void {
  if (runtimeModulesDir === undefined || runtimeModulesDir === '') return
  const link = join(pluginsDir, 'node_modules')
  if (existsSync(link)) return
  try {
    mkdirSync(pluginsDir, { recursive: true })
    symlinkSync(runtimeModulesDir, link, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (_linkError) {
    // 链接创建失败时仍保留已下载插件，实际加载会给出可诊断的模块缺失错误。
  }
}

/**
 * 确保插件版本已下载、校验并解压到本地缓存。
 * @param api - 元枢 API 基础地址。
 * @param authorization - Bearer 令牌。
 * @param tenant - 当前租户标识。
 * @param plugin - 后台生效插件。
 * @param version - 目标版本。
 * @param workbenchVersion - 当前工作台版本。
 * @param pluginsDir - 本地插件缓存根目录。
 * @param signal - 请求取消信号。
 * @param options - 可选的 fetch 替身与运行时模块目录。
 * @returns 可挂载的缓存插件信息。
 */
export async function resolveCachedPlugin(
  api: string, authorization: string, tenant: string, plugin: EffectivePlugin, version: EffectivePluginVersion,
  workbenchVersion: string, pluginsDir: string, signal: AbortSignal,
  options: { readonly fetchImpl?: typeof fetch; readonly runtimeModulesDir?: string } = {},
): Promise<CachedPlugin> {
  const entryId = pluginEntryId(plugin.pluginKey, plugin.id)
  const targetDir = join(pluginsDir, 'plugins', String(plugin.id), String(version.id))
  const cached = readCachedManifest(targetDir, plugin)
  if (cached !== undefined) {
    ensureModulesLink(pluginsDir, options.runtimeModulesDir)
    return {
      pluginId: plugin.id,
      pluginKey: plugin.pluginKey,
      versionId: version.id,
      version: cached.version,
      packageName: cached.packageName,
      description: cached.description,
      dir: targetDir,
      entryPath: cached.entryPath,
      sha256: version.sha256,
      entryId,
    }
  }
  const bytes = await downloadArchive(api, authorization, tenant, plugin, version, workbenchVersion, signal, options.fetchImpl ?? fetch)
  mkdirSync(join(pluginsDir, 'plugins', String(plugin.id)), { recursive: true })
  const temporary = mkdtempSync(join(pluginsDir, 'plugins', String(plugin.id), '.tmp-'))
  try {
    extractArchive(bytes, temporary)
    const manifestPath = join(temporary, 'package.json')
    if (!existsSync(manifestPath)) {
      throw new PluginSyncError('manifest-invalid', '插件包缺少 package.json')
    }
    let manifestRecord: Record<string, unknown> | undefined
    try {
      manifestRecord = recordOf(JSON.parse(readFileSync(manifestPath, 'utf8')))
    } catch (_invalidManifest) {
      throw new PluginSyncError('manifest-invalid', '插件包 package.json 无法解析')
    }
    if (manifestRecord === undefined) throw new PluginSyncError('manifest-invalid', '插件包 package.json 无效')
    const packageName = text(manifestRecord.name)
    const packageVersion = text(manifestRecord.version)
    if (packageName === '' || packageVersion === '') {
      throw new PluginSyncError('manifest-invalid', '插件包 package.json 缺少名称或版本')
    }
    const entryRelative = safeRelativeEntry(manifestRecord)
    const entryPath = join(targetDir, entryRelative)
    if (!existsSync(join(temporary, entryRelative))) {
      throw new PluginSyncError('manifest-invalid', `插件入口不存在：${entryRelative}`)
    }
    if (existsSync(targetDir)) rmSync(targetDir, { recursive: true, force: true })
    renameSync(temporary, targetDir)
    ensureModulesLink(pluginsDir, options.runtimeModulesDir)
    return {
      pluginId: plugin.id,
      pluginKey: plugin.pluginKey,
      versionId: version.id,
      version: packageVersion,
      packageName,
      description: text(manifestRecord.description) || plugin.description,
      dir: targetDir,
      entryPath,
      sha256: version.sha256,
      entryId,
    }
  } catch (error) {
    rmSync(temporary, { recursive: true, force: true })
    throw error
  }
}

function statePath(pluginsDir: string, tenant: string, userId: string): string {
  return join(pluginsDir, 'state', tenant, `${userId}.json`)
}

/**
 * 读取上次成功同步的插件缓存清单。
 * @param pluginsDir - 本地插件缓存根目录。
 * @param tenant - 租户标识。
 * @param userId - 员工标识。
 * @returns 缓存有效插件列表；文件缺失或损坏返回 undefined。
 */
export function readCachedPlugins(pluginsDir: string, tenant: string, userId: string): readonly CachedPlugin[] | undefined {
  const file = statePath(pluginsDir, tenant, userId)
  if (!existsSync(file)) return undefined
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'))
    const record = recordOf(parsed)
    if (record?.version !== PLUGIN_STATE_VERSION || !Array.isArray(record.plugins)) return undefined
    const plugins: CachedPlugin[] = []
    for (const item of record.plugins) {
      const row = recordOf(item)
      if (row === undefined) continue
      const pluginId = positiveInt(row.pluginId)
      const versionId = positiveInt(row.versionId)
      const entryId = text(row.entryId)
      const packageName = text(row.packageName)
      const version = text(row.version)
      const dir = text(row.dir)
      const entryPath = text(row.entryPath)
      const pluginKey = text(row.pluginKey)
      if (pluginId === undefined || versionId === undefined || entryId === ''
        || packageName === '' || version === '' || dir === '' || entryPath === '' || pluginKey === '') continue
      if (!existsSync(entryPath)) continue
      plugins.push({
        pluginId, pluginKey, versionId, version, packageName,
        description: text(row.description), dir, entryPath,
        sha256: text(row.sha256), entryId,
      })
    }
    return plugins
  } catch (_invalidState) {
    // 损坏或旧格式状态文件触发重新向后台同步。
    return undefined
  }
}

/**
 * 保存本次成功解析的插件缓存清单，供后台不可用时兜底。
 * @param pluginsDir - 本地插件缓存根目录。
 * @param tenant - 租户标识。
 * @param userId - 员工标识。
 * @param plugins - 成功挂载的插件。
 */
export function writeCachedPlugins(pluginsDir: string, tenant: string, userId: string, plugins: readonly CachedPlugin[]): void {
  const file = statePath(pluginsDir, tenant, userId)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${JSON.stringify({ version: PLUGIN_STATE_VERSION, plugins }, null, 2)}\n`)
}
