/** 元枢预制插件更新：按固定配置检查插件市场索引并更新可覆盖的预制插件。 */
import semver from 'semver'
import type { YuanshuConfig, YuanshuPluginUpdateMode } from '@deepseek-ai/dsh-yuanshu-config'
import type { MarketListingEntry, MarketListingVersion } from '@deepseek-ai/dsh-plugin-market'
import type {
  BundleInfo, ChangeResult, InstallBundleOptions, ManagementError, PluginUpdateResult, RestartReason,
  UpdateBundleOptions,
} from '@deepseek-ai/dsh-plugin-manager/types'

/** 插件市场服务的最小子集；索引未配置或插件市场未挂载时不执行更新。 */
export interface YuanshuPluginMarket {
  /** 读取一个已配置索引中的插件条目。 */
  entry(url: string, name: string): Promise<MarketListingEntry | undefined>
}

/** 插件管理器服务的最小子集。 */
export interface YuanshuPluginManager {
  /** 读取指定包名的组合包状态。 */
  listBundles(options?: { readonly names?: readonly string[] }): Promise<readonly BundleInfo[]>
  /** 把已安装的 profile 直接更新到精确版本。 */
  updateBundle(name: string, version: string, options?: UpdateBundleOptions): Promise<PluginUpdateResult>
  /** 安装一个精确的包规格。 */
  installBundle(spec: string, options?: InstallBundleOptions): Promise<ChangeResult>
}

/** 宿主日志的最小接口。 */
export interface YuanshuPluginUpdaterLogger {
  /** 记录正常更新检查与更新结果。 */
  info(message: string): void
  /** 记录更新失败等需要关注的诊断。 */
  warn(message: string): void
}

/** 一处可用更新。 */
export interface YuanshuPluginAvailableUpdate {
  readonly pluginId: string
  readonly package: string
  readonly installedVersion: string
  readonly availableVersion: string
  readonly spec: string
}

/** 一次已应用的更新。 */
export interface YuanshuPluginAppliedUpdate {
  readonly pluginId: string
  readonly package: string
  readonly from: string
  readonly to: string
  readonly application: ChangeResult['application']
  readonly restartReason?: RestartReason
}

/** 一次更新检查或应用的失败项。 */
export interface YuanshuPluginUpdateFailure {
  readonly pluginId: string
  readonly package: string
  readonly message: string
}

/** 最近一次插件更新状态。 */
export interface YuanshuPluginUpdaterState {
  readonly mode: YuanshuPluginUpdateMode
  readonly checking: boolean
  readonly lastCheckedAt?: string
  readonly available: readonly YuanshuPluginAvailableUpdate[]
  readonly applied: readonly YuanshuPluginAppliedUpdate[]
  readonly errors: readonly YuanshuPluginUpdateFailure[]
}

/** 更新结果中与状态记录相关的字段。 */
interface UpdateOutcome {
  readonly application: ChangeResult['application']
  readonly version?: string
  readonly restartReason?: RestartReason
  readonly error?: ManagementError
  readonly pendingBuilds?: readonly string[]
}

function outcomeOfUpdate(result: PluginUpdateResult): UpdateOutcome {
  const { result: change } = result
  return {
    application: change.application,
    ...(change.version === undefined ? {} : { version: change.version }),
    ...(change.restartReason === undefined ? {} : { restartReason: change.restartReason }),
    ...(change.error === undefined ? {} : { error: change.error }),
    ...(change.pendingBuilds === undefined ? {} : { pendingBuilds: change.pendingBuilds }),
  }
}

function failed(application: ChangeResult['application']): boolean {
  return application === 'failed' || application === 'cancelled'
}

function failureMessage(outcome: UpdateOutcome): string {
  const base = outcome.error?.diagnostic ?? outcome.error?.code ?? outcome.application
  return outcome.pendingBuilds !== undefined && outcome.pendingBuilds.length > 0
    ? `${base}; 等待构建脚本审批：${outcome.pendingBuilds.join(', ')}`
    : base
}

function intervalMilliseconds(minutes: number): number {
  return Math.min(Math.max(1, Math.round(minutes * 60_000)), 2_147_483_647)
}

/**
 * 在已配置索引中为预制插件查找一个高于当前版本且兼容的默认版本。
 * @param market - 插件市场服务。
 * @param indexes - 固定配置中的默认插件索引地址。
 * @param packageName - 预制插件包名。
 * @param installedVersion - 当前安装版本。
 * @returns 可用的最高兼容版本及其所在条目；没有更新时返回 undefined。
 */
export async function findPresetUpdate(
  market: YuanshuPluginMarket,
  indexes: readonly string[],
  packageName: string,
  installedVersion: string,
): Promise<{ readonly entry: MarketListingEntry; readonly version: MarketListingVersion } | undefined> {
  let best: { readonly entry: MarketListingEntry; readonly version: MarketListingVersion } | undefined
  for (const url of indexes) {
    let entry: MarketListingEntry | undefined
    try {
      entry = await market.entry(url, packageName)
    } catch (_unavailableIndex) {
      // 单个索引不可读不阻止继续检查其他默认来源。
      continue
    }
    if (entry?.defaultVersion === undefined) continue
    const version = entry.versions.find(candidate => candidate.version === entry.defaultVersion)
    if (version === undefined || !version.compatibility.compatible) continue
    if (semver.valid(version.version) === null || !semver.gt(version.version, installedVersion)) continue
    if (best === undefined || semver.gt(version.version, best.version.version)) best = { entry, version }
  }
  return best
}

/** 按固定配置检查和更新预制插件。 */
export class YuanshuPluginUpdater {
  private state: YuanshuPluginUpdaterState
  private inFlight: Promise<YuanshuPluginUpdaterState> | undefined

  /**
   * @param config - 固定配置，提供预制插件清单、更新策略和默认插件来源。
   * @param manager - 插件管理器服务。
   * @param market - 当前插件市场服务；未挂载时返回 undefined。
   * @param logger - 宿主日志。
   */
  constructor(
    private readonly config: Pick<YuanshuConfig, 'presetPlugins' | 'pluginUpdates' | 'pluginMarket'>,
    private readonly manager: YuanshuPluginManager,
    private readonly market: () => YuanshuPluginMarket | undefined,
    private readonly logger: YuanshuPluginUpdaterLogger,
  ) {
    this.state = { mode: config.pluginUpdates.mode, checking: false, available: [], applied: [], errors: [] }
  }

  /** 最近一次检查与更新状态。 */
  get current(): YuanshuPluginUpdaterState {
    return this.state
  }

  /** 定时检查间隔，毫秒。 */
  get intervalMs(): number {
    return intervalMilliseconds(this.config.pluginUpdates.checkIntervalMinutes)
  }

  /**
   * 检查全部启用的预制插件；默认仅在 `auto` 模式下应用更新。
   * @param apply - 是否应用找到的新版本；省略时由 `pluginUpdates.mode` 决定。
   * @returns 检查完成后的状态。
   */
  check(apply: boolean = this.config.pluginUpdates.mode === 'auto'): Promise<YuanshuPluginUpdaterState> {
    if (this.inFlight !== undefined) return this.inFlight
    const operation = this.run(apply).finally(() => { this.inFlight = undefined })
    this.inFlight = operation
    return operation
  }

  /**
   * 显式应用可用更新；供手动更新入口调用。
   * @returns 检查并应用完成后的状态。
   */
  apply(): Promise<YuanshuPluginUpdaterState> {
    return this.check(true)
  }

  private async run(apply: boolean): Promise<YuanshuPluginUpdaterState> {
    const presets = this.config.presetPlugins.filter(preset => preset.enabled)
    if (presets.length === 0) return this.state
    const market = this.market()
    if (market === undefined) {
      this.logger.warn('yuanshu plugin updater: 插件市场服务未挂载，跳过预制插件更新检查')
      return this.state
    }
    this.state = { ...this.state, checking: true, errors: [] }
    const available: YuanshuPluginAvailableUpdate[] = []
    const applied: YuanshuPluginAppliedUpdate[] = []
    const errors: YuanshuPluginUpdateFailure[] = []
    try {
      const bundles = await this.manager.listBundles({ names: presets.map(preset => preset.package) })
      for (const preset of presets) {
        try {
          const bundle = bundles.find(candidate => candidate.name === preset.package)
          if (bundle?.version === undefined || semver.valid(bundle.version) === null) {
            errors.push({ pluginId: preset.id, package: preset.package, message: '未找到已安装且版本有效的预制插件' })
            continue
          }
          const found = await findPresetUpdate(market, this.config.pluginMarket.defaultIndexes, preset.package, bundle.version)
          if (found === undefined) continue
          const candidate: YuanshuPluginAvailableUpdate = {
            pluginId: preset.id,
            package: preset.package,
            installedVersion: bundle.version,
            availableVersion: found.version.version,
            spec: found.version.install.spec,
          }
          available.push(candidate)
          if (!apply) {
            this.logger.info(`yuanshu plugin updater: ${preset.package} ${bundle.version} -> ${found.version.version} 可用`)
            continue
          }
          const outcome = await this.update(preset.package, bundle, found.version)
          if (failed(outcome.application)) {
            errors.push({ pluginId: preset.id, package: preset.package, message: failureMessage(outcome) })
            this.logger.warn(`yuanshu plugin updater: ${preset.package} 更新到 ${found.version.version} 失败：${failureMessage(outcome)}`)
            continue
          }
          applied.push({
            pluginId: preset.id,
            package: preset.package,
            from: bundle.version,
            to: found.version.version,
            application: outcome.application,
            ...(outcome.restartReason === undefined ? {} : { restartReason: outcome.restartReason }),
          })
          this.logger.info(`yuanshu plugin updater: ${preset.package} ${bundle.version} -> ${found.version.version} (${outcome.application})`)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          errors.push({ pluginId: preset.id, package: preset.package, message })
          this.logger.warn(`yuanshu plugin updater: ${preset.package} 更新检查失败：${message}`)
        }
      }
      // 成功应用的更新不再保留在可用列表；失败项保留供重试。
      const appliedPackages = new Set(applied.map(item => item.package))
      const remaining = available.filter(item => !appliedPackages.has(item.package))
      this.state = {
        mode: this.config.pluginUpdates.mode,
        checking: false,
        lastCheckedAt: new Date().toISOString(),
        available: remaining,
        applied: [...this.state.applied, ...applied],
        errors,
      }
      return this.state
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.logger.warn(`yuanshu plugin updater: 更新检查失败：${message}`)
      this.state = { ...this.state, checking: false, lastCheckedAt: new Date().toISOString(), errors: [{ pluginId: '', package: '', message }] }
      return this.state
    }
  }

  private async update(packageName: string, bundle: BundleInfo, version: MarketListingVersion): Promise<UpdateOutcome> {
    const install = version.install
    const registry = install.registry
    const baseUpdateOptions: UpdateBundleOptions = { ...(registry === undefined ? {} : { registry }) }
    const registrySpec = install.spec.startsWith(`${packageName}@`)
    if (registrySpec) {
      if (bundle.availability === 'installation' || bundle.overridable === true || bundle.update === 'registry') {
        return this.retryWithBuildApproval(baseUpdateOptions, async options =>
          outcomeOfUpdate(await this.manager.updateBundle(packageName, version.version, options)))
      }
      throw new Error(`${packageName} 当前不支持从注册表更新`)
    }
    if (bundle.availability === 'installation') {
      const options: InstallBundleOptions = {
        enabled: true, expected: { name: packageName, version: version.version },
        ...(registry === undefined ? {} : { registry }),
      }
      return this.retryWithBuildApproval(options, async (current) => {
        const result = await this.manager.installBundle(install.spec, current)
        return {
          application: result.application,
          ...(result.version === undefined ? {} : { version: result.version }),
          ...(result.restartReason === undefined ? {} : { restartReason: result.restartReason }),
          ...(result.error === undefined ? {} : { error: result.error }),
          ...(result.pendingBuilds === undefined ? {} : { pendingBuilds: result.pendingBuilds }),
        }
      })
    }
    if (bundle.update === 'git') {
      const options: UpdateBundleOptions = { ...baseUpdateOptions, spec: install.spec }
      return this.retryWithBuildApproval(options, async current =>
        outcomeOfUpdate(await this.manager.updateBundle(packageName, version.version, current)))
    }
    throw new Error(`${packageName} 当前不支持该更新来源`)
  }

  private async retryWithBuildApproval<T extends UpdateBundleOptions | InstallBundleOptions>(
    options: T,
    run: (options: T) => Promise<UpdateOutcome>,
  ): Promise<UpdateOutcome> {
    const first = await run(options)
    if (!failed(first.application) || this.config.pluginUpdates.requireBuildScriptApproval
      || first.pendingBuilds === undefined || first.pendingBuilds.length === 0) return first
    const approved = { ...options, approvedBuilds: [...first.pendingBuilds] }
    return run(approved)
  }
}
