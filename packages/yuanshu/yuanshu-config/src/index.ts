/** 元枢固定配置：读取、校验并统一提供后台地址、软件更新和插件更新配置。 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** 元枢后台服务地址配置。 */
export interface YuanshuEndpoints {
  /** 元枢身份与通用接口基地址。 */
  readonly platformApi: string
  /** 元枢 MCP 接入地址。 */
  readonly mcpUrl: string
  /** 元枢业务数据接口基地址。 */
  readonly dataApi: string
  /** 资料库接口基地址。 */
  readonly doclibApi: string
  /** 技能市场接口基地址。 */
  readonly skillsApi: string
  /** 问题反馈接口基地址。 */
  readonly feedbackApi: string
  /** 登录服务接口基地址。 */
  readonly loginApi: string
  /** 租户校验接口基地址。 */
  readonly tenantApi: string
}

/** 元枢运行时参数配置。 */
export interface YuanshuRuntimeConfig {
  /** 元枢 MCP OAuth 客户端标识。 */
  readonly mcpClientId: string
  /** MCP 首次连接与工具发现超时，毫秒。 */
  readonly mcpStartupTimeoutMs: number
  /** MCP 工具请求超时，毫秒。 */
  readonly mcpRequestTimeoutMs: number
  /** 租户插件目录；相对路径基于固定配置文件所在根目录解析，留空表示不挂载。 */
  readonly tenantsDir: string
}

/** 桌面软件更新渠道。 */
export type YuanshuAppUpdateChannel = 'stable' | 'develop' | 'nightly'

/** 按平台覆盖的软件更新源地址；未配置的平台回退到顶层 url。 */
export interface YuanshuAppUpdateUrls {
  /** macOS 更新源地址，支持 Gitee、GitCode、GitHub 公开仓库或通用更新根地址。 */
  readonly mac?: string
  /** Windows 更新源地址，支持 Gitee、GitCode、GitHub 公开仓库或通用更新根地址。 */
  readonly win?: string
  /** Linux 更新源地址，支持 Gitee、GitCode、GitHub 公开仓库或通用更新根地址。 */
  readonly linux?: string
}

/** 桌面软件自动更新配置。 */
export interface YuanshuAppUpdateConfig {
  /** 软件更新源地址；为空时禁用在线更新。 */
  readonly url: string
  /** 按平台覆盖的更新源地址；平台地址为空或缺失时回退到 url。 */
  readonly urls?: YuanshuAppUpdateUrls
  /** 默认更新渠道。 */
  readonly channel: YuanshuAppUpdateChannel
  /** 是否自动检查软件更新。 */
  readonly autoCheck: boolean
  /** 自动检查周期，分钟。 */
  readonly checkIntervalMinutes: number
  /** 是否后台自动下载更新。 */
  readonly autoDownload: boolean
  /** 安装前是否需要用户确认。 */
  readonly requireUserConfirmation: boolean
}

/** 插件市场来源配置。 */
export interface YuanshuPluginMarketConfig {
  /** 基础分支默认插件源地址。 */
  readonly defaultIndexes: readonly string[]
  /** 是否允许用户自行添加插件源。 */
  readonly allowUserIndexes: boolean
}

/** 插件自动更新模式。 */
export type YuanshuPluginUpdateMode = 'manual' | 'notify' | 'auto'

/** 插件更新生效时机。 */
export type YuanshuPluginUpdateApplyTiming = 'next-start' | 'immediate'

/** 预制插件更新策略。 */
export interface YuanshuPluginUpdatesConfig {
  /** 插件更新模式。 */
  readonly mode: YuanshuPluginUpdateMode
  /** 插件更新检查周期，分钟。 */
  readonly checkIntervalMinutes: number
  /** 新版本生效时机。 */
  readonly applyTiming: YuanshuPluginUpdateApplyTiming
  /** 新版本需要安装构建脚本审批时是否暂停自动更新。 */
  readonly requireBuildScriptApproval: boolean
}

/** 离线内置的预制插件条目。 */
export interface YuanshuPresetPlugin {
  /** 插件条目标识。 */
  readonly id: string
  /** 插件包名。 */
  readonly package: string
  /** 是否默认启用。 */
  readonly enabled: boolean
}

/** 固定配置文件完整内容。 */
export interface YuanshuConfig {
  /** 配置结构版本。 */
  readonly schemaVersion: 1
  /** 后台服务地址。 */
  readonly endpoints: YuanshuEndpoints
  /** 运行时参数。 */
  readonly runtime: YuanshuRuntimeConfig
  /** 软件自动更新配置。 */
  readonly appUpdate: YuanshuAppUpdateConfig
  /** 插件市场默认来源配置。 */
  readonly pluginMarket: YuanshuPluginMarketConfig
  /** 预制插件更新策略。 */
  readonly pluginUpdates: YuanshuPluginUpdatesConfig
  /** 离线内置预制插件清单。 */
  readonly presetPlugins: readonly YuanshuPresetPlugin[]
}

/** 固定配置文件路径解析选项。 */
export interface YuanshuConfigPathOptions {
  /** 显式配置文件路径，优先于其他来源。 */
  readonly file?: string
  /** 环境变量，默认读取 process.env。 */
  readonly env?: NodeJS.ProcessEnv
  /** 安装包资源目录；显式传入时优先于 process.resourcesPath。 */
  readonly resourcesPath?: string
  /** 工作目录，默认读取 process.cwd()。 */
  readonly cwd?: string
  /** 模块地址，用于从当前模块向上查找仓库根目录。 */
  readonly moduleUrl?: string
}

/** 读取固定配置文件时返回路径与内容。 */
export interface YuanshuConfigFile {
  /** 最终使用的配置文件绝对路径。 */
  readonly path: string
  /** 校验后的配置内容。 */
  readonly config: YuanshuConfig
}

/** 元枢配置缺失、格式错误或字段不合法时抛出的错误。 */
export class YuanshuConfigError extends Error {
  /** 出错字段路径；无法定位字段时为空字符串。 */
  readonly field: string
  /** 读取的配置文件路径；尚未定位文件时为空字符串。 */
  readonly file: string

  /**
   * @param message - 可操作的错误说明。
   * @param options - 配置文件与字段定位信息。
   */
  constructor(message: string, options: { readonly file?: string; readonly field?: string } = {}) {
    super(message)
    this.name = 'YuanshuConfigError'
    this.file = options.file ?? ''
    this.field = options.field ?? ''
  }
}

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function fail(file: string, field: string, message: string): never {
  throw new YuanshuConfigError(`${file} 的字段 ${field} 无效：${message}`, { file, field })
}

function recordAt(file: string, field: string, value: unknown): UnknownRecord {
  if (!isRecord(value)) fail(file, field, '必须是对象')
  return value
}

function stringAt(file: string, field: string, value: unknown, allowEmpty = false): string {
  if (typeof value !== 'string') fail(file, field, '必须是字符串')
  const text = value.trim()
  if (!allowEmpty && text === '') fail(file, field, '不能为空')
  return text
}

function booleanAt(file: string, field: string, value: unknown): boolean {
  if (typeof value !== 'boolean') fail(file, field, '必须是布尔值')
  return value
}

function numberAt(file: string, field: string, value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) fail(file, field, '必须是正数')
  return value
}

function httpUrlAt(file: string, field: string, value: unknown): string {
  const text = stringAt(file, field, value)
  let url: URL
  try {
    url = new URL(text)
  } catch (_invalidUrl) {
    fail(file, field, '必须是有效的 http(s) 地址')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') fail(file, field, '必须使用 http 或 https 协议')
  return url.href.replace(/\/+$/u, '')
}

function marketIndexAt(file: string, field: string, value: unknown): string {
  const text = stringAt(file, field, value)
  if (!/^(?:https?|git\+(?:https|ssh)):\/\/\S+$/u.test(text)) fail(file, field, '必须是有效的 http(s) 或 git 地址')
  return text
}

function parseEndpoints(file: string, value: unknown): YuanshuEndpoints {
  const record = recordAt(file, 'endpoints', value)
  return {
    platformApi: httpUrlAt(file, 'endpoints.platformApi', record.platformApi),
    mcpUrl: httpUrlAt(file, 'endpoints.mcpUrl', record.mcpUrl),
    dataApi: httpUrlAt(file, 'endpoints.dataApi', record.dataApi),
    doclibApi: httpUrlAt(file, 'endpoints.doclibApi', record.doclibApi),
    skillsApi: httpUrlAt(file, 'endpoints.skillsApi', record.skillsApi),
    feedbackApi: httpUrlAt(file, 'endpoints.feedbackApi', record.feedbackApi),
    loginApi: httpUrlAt(file, 'endpoints.loginApi', record.loginApi),
    tenantApi: httpUrlAt(file, 'endpoints.tenantApi', record.tenantApi),
  }
}

function parseRuntime(file: string, value: unknown): YuanshuRuntimeConfig {
  const record = recordAt(file, 'runtime', value)
  return {
    mcpClientId: stringAt(file, 'runtime.mcpClientId', record.mcpClientId),
    mcpStartupTimeoutMs: numberAt(file, 'runtime.mcpStartupTimeoutMs', record.mcpStartupTimeoutMs),
    mcpRequestTimeoutMs: numberAt(file, 'runtime.mcpRequestTimeoutMs', record.mcpRequestTimeoutMs),
    tenantsDir: stringAt(file, 'runtime.tenantsDir', record.tenantsDir, true),
  }
}

function parseAppUpdateUrls(file: string, value: unknown): YuanshuAppUpdateUrls {
  const record = recordAt(file, 'appUpdate.urls', value)
  const result: { mac?: string; win?: string; linux?: string } = {}
  for (const key of ['mac', 'win', 'linux'] as const) {
    if (record[key] === undefined) continue
    const raw = stringAt(file, `appUpdate.urls.${key}`, record[key], true)
    if (raw !== '') result[key] = httpUrlAt(file, `appUpdate.urls.${key}`, raw)
  }
  return result
}

function parseAppUpdate(file: string, value: unknown): YuanshuAppUpdateConfig {
  const record = recordAt(file, 'appUpdate', value)
  const rawUrl = stringAt(file, 'appUpdate.url', record.url, true)
  const url = rawUrl === '' ? '' : httpUrlAt(file, 'appUpdate.url', rawUrl)
  const urls = record.urls === undefined ? undefined : parseAppUpdateUrls(file, record.urls)
  const channel = record.channel
  if (channel !== 'stable' && channel !== 'develop' && channel !== 'nightly') {
    fail(file, 'appUpdate.channel', '只能是 stable、develop 或 nightly')
  }
  return {
    url,
    ...(urls === undefined ? {} : { urls }),
    channel,
    autoCheck: booleanAt(file, 'appUpdate.autoCheck', record.autoCheck),
    checkIntervalMinutes: numberAt(file, 'appUpdate.checkIntervalMinutes', record.checkIntervalMinutes),
    autoDownload: booleanAt(file, 'appUpdate.autoDownload', record.autoDownload),
    requireUserConfirmation: booleanAt(file, 'appUpdate.requireUserConfirmation', record.requireUserConfirmation),
  }
}

function parsePluginMarket(file: string, value: unknown): YuanshuPluginMarketConfig {
  const record = recordAt(file, 'pluginMarket', value)
  if (!Array.isArray(record.defaultIndexes) || record.defaultIndexes.length === 0) {
    fail(file, 'pluginMarket.defaultIndexes', '必须是非空数组')
  }
  const seen = new Set<string>()
  const defaultIndexes = record.defaultIndexes.map((entry, index) => {
    const url = marketIndexAt(file, `pluginMarket.defaultIndexes[${index}]`, entry)
    if (seen.has(url)) fail(file, `pluginMarket.defaultIndexes[${index}]`, '不能重复')
    seen.add(url)
    return url
  })
  return {
    defaultIndexes,
    allowUserIndexes: booleanAt(file, 'pluginMarket.allowUserIndexes', record.allowUserIndexes),
  }
}

function parsePluginUpdates(file: string, value: unknown): YuanshuPluginUpdatesConfig {
  const record = recordAt(file, 'pluginUpdates', value)
  const mode = record.mode
  if (mode !== 'manual' && mode !== 'notify' && mode !== 'auto') fail(file, 'pluginUpdates.mode', '只能是 manual、notify 或 auto')
  const applyTiming = record.applyTiming
  if (applyTiming !== 'next-start' && applyTiming !== 'immediate') fail(file, 'pluginUpdates.applyTiming', '只能是 next-start 或 immediate')
  return {
    mode,
    checkIntervalMinutes: numberAt(file, 'pluginUpdates.checkIntervalMinutes', record.checkIntervalMinutes),
    applyTiming,
    requireBuildScriptApproval: booleanAt(file, 'pluginUpdates.requireBuildScriptApproval', record.requireBuildScriptApproval),
  }
}

function parsePresetPlugins(file: string, value: unknown): readonly YuanshuPresetPlugin[] {
  if (!Array.isArray(value)) fail(file, 'presetPlugins', '必须是数组')
  const ids = new Set<string>()
  const packages = new Set<string>()
  return value.map((entry, index) => {
    const field = `presetPlugins[${index}]`
    const record = recordAt(file, field, entry)
    const id = stringAt(file, `${field}.id`, record.id)
    const packageName = stringAt(file, `${field}.package`, record.package)
    if (ids.has(id)) fail(file, `${field}.id`, '不能重复')
    if (packages.has(packageName)) fail(file, `${field}.package`, '不能重复')
    ids.add(id)
    packages.add(packageName)
    return {
      id,
      package: packageName,
      enabled: booleanAt(file, `${field}.enabled`, record.enabled),
    }
  })
}

function validateConfig(file: string, value: unknown): YuanshuConfig {
  const record = recordAt(file, '', value)
  if (record.schemaVersion !== 1) fail(file, 'schemaVersion', '当前只支持版本 1')
  return {
    schemaVersion: 1,
    endpoints: parseEndpoints(file, record.endpoints),
    runtime: parseRuntime(file, record.runtime),
    appUpdate: parseAppUpdate(file, record.appUpdate),
    pluginMarket: parsePluginMarket(file, record.pluginMarket),
    pluginUpdates: parsePluginUpdates(file, record.pluginUpdates),
    presetPlugins: parsePresetPlugins(file, record.presetPlugins),
  }
}

function findUpward(start: string): string | undefined {
  let current = resolve(start)
  for (;;) {
    const candidate = join(current, 'config', 'yuanshu.json')
    if (existsSync(candidate)) return candidate
    const parent = dirname(current)
    if (parent === current) return undefined
    current = parent
  }
}

function resourcesPathFrom(options: YuanshuConfigPathOptions): string | undefined {
  if (options.resourcesPath !== undefined) return options.resourcesPath.trim()
  const processWithResources = process as NodeJS.Process & { readonly resourcesPath?: unknown }
  const value = processWithResources.resourcesPath
  return typeof value === 'string' ? value.trim() : undefined
}

/**
 * 解析元枢固定配置文件路径。
 * @param options - 可选的环境、资源目录、工作目录和模块地址覆盖。
 * @returns 固定配置文件绝对路径。
 */
export function resolveYuanshuConfigPath(options: YuanshuConfigPathOptions = {}): string {
  if (options.file !== undefined && options.file.trim() !== '') return resolve(options.file)
  const env = options.env ?? process.env
  const configured = env.YUANSHU_CONFIG_FILE?.trim()
  if (configured !== undefined && configured !== '') return resolve(configured)
  const resourcesPath = resourcesPathFrom(options)
  if (resourcesPath !== undefined && resourcesPath !== '') {
    const candidate = join(resourcesPath, 'config', 'yuanshu.json')
    if (existsSync(candidate)) return candidate
  }
  const fromCwd = findUpward(options.cwd ?? process.cwd())
  if (fromCwd !== undefined) return fromCwd
  const modulePath = fileURLToPath(options.moduleUrl ?? import.meta.url)
  const fromModule = findUpward(dirname(modulePath))
  if (fromModule !== undefined) return fromModule
  throw new YuanshuConfigError('找不到元枢固定配置文件 config/yuanshu.json；请确认安装包包含该文件，或设置 YUANSHU_CONFIG_FILE 指向配置文件。')
}

/**
 * 读取并校验元枢固定配置文件。
 * @param options - 配置文件定位选项。
 * @returns 校验后的元枢配置。
 */
export function loadYuanshuConfigFile(options: YuanshuConfigPathOptions = {}): YuanshuConfigFile {
  const path = resolveYuanshuConfigPath(options)
  let content: string
  try {
    content = readFileSync(path, 'utf8')
  } catch (error) {
    throw new YuanshuConfigError(`无法读取元枢固定配置文件 ${path}：${error instanceof Error ? error.message : String(error)}`, { file: path })
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(content)
  } catch (error) {
    throw new YuanshuConfigError(`元枢固定配置文件 ${path} 不是有效的 JSON：${error instanceof Error ? error.message : String(error)}`, { file: path })
  }
  return { path, config: validateConfig(path, parsed) }
}

/**
 * 读取并校验元枢固定配置。
 * @param options - 配置文件定位选项。
 * @returns 校验后的元枢配置。
 */
export function loadYuanshuConfig(options: YuanshuConfigPathOptions = {}): YuanshuConfig {
  return loadYuanshuConfigFile(options).config
}

/**
 * 将固定配置文件中的相对资源路径解析到配置根目录；配置根目录是 config/ 的上一级。
 * @param relativePath - 配置中的相对路径或绝对路径。
 * @param options - 配置文件定位选项。
 * @returns 解析后的绝对路径。
 */
export function resolveYuanshuConfigAssetPath(relativePath: string, options: YuanshuConfigPathOptions = {}): string {
  if (isAbsolute(relativePath)) return relativePath
  const configPath = resolveYuanshuConfigPath(options)
  return resolve(dirname(dirname(configPath)), relativePath)
}
