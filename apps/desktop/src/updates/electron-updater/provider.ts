/** Generic-provider extension attaching source-identification headers only to feed metadata requests. */
import type { OutgoingHttpHeaders } from 'node:http'
import type { URL } from 'node:url'
import type { AppUpdater, UpdateCheckResult } from 'electron-updater'
import { GenericProvider } from 'electron-updater/out/providers/GenericProvider.js'
import type { ProviderRuntimeOptions } from 'electron-updater/out/providers/Provider.js'
import type { DesktopUpdateChannel } from '../../update-channel.ts'
import type { DesktopUpdateConfigVersion } from '../../update-settings.ts'
import { GiteeReleaseProvider, type GiteeFeedConfig } from '../gitee/provider.ts'
import { GitHubReleaseProvider, type GitHubFeedConfig } from '../github/provider.ts'


/** Nightly unlock eligibility: `default` before unlock, `explicit` afterward, regardless of selected channel. */
export type DesktopChannelSource = 'default' | 'explicit'
/** Platform identifier sent on feed metadata requests, matching Platform client headers. */
export type DesktopFeedPlatform = 'desktop-mac' | 'desktop-win' | 'desktop-linux'
/** CPU architecture identifier sent on feed metadata requests. */
export type DesktopFeedArch = 'arm64' | 'x64'
/** Generic server options consumed by electron-updater's GenericProvider. */
export type GenericProviderConfiguration = ConstructorParameters<typeof GenericProvider>[0]

/** Fixed generic feed settings that replace app-update.yml's provider URL when present. */
export interface DesktopUpdateFeedOverride {
  readonly kind?: 'generic'
  readonly url: string
  readonly channel: DesktopUpdateChannel
  readonly updaterCacheDirName: string
}

/** 替换 app-update.yml 的 Gitee 公开仓库 Release 更新源设置。 */
export interface DesktopGiteeFeedOverride extends GiteeFeedConfig {
  readonly kind: 'gitee'
  readonly updaterCacheDirName: string
}

/** Fixed GitHub public repository release settings that replace app-update.yml. */
export interface DesktopGitHubFeedOverride extends GitHubFeedConfig {
  readonly kind: 'github'
  readonly updaterCacheDirName: string
}

/** 替换 app-update.yml 的 GitCode 公开仓库 Release 更新源设置。 */
export interface DesktopGitCodeFeedOverride extends GiteeFeedConfig {
  readonly kind: 'gitcode'
  readonly apiOrigin: string
  readonly updaterCacheDirName: string
}

/** 公开仓库 Release 更新源设置，涵盖 Gitee 与 GitCode。 */
export type DesktopReleaseFeedOverride = DesktopGiteeFeedOverride | DesktopGitCodeFeedOverride

/** Fixed update source settings resolved from config/yuanshu.json. */
export type DesktopUpdateFeedConfiguration =
  DesktopUpdateFeedOverride | DesktopReleaseFeedOverride | DesktopGitHubFeedOverride

/**
 * Whether a fixed feed configuration points at a public release repository (Gitee or GitCode).
 * @param feed - Fixed feed settings.
 * @returns true for Gitee or GitCode release sources.
 */
export function isGiteeFeed(feed: DesktopUpdateFeedConfiguration): feed is DesktopReleaseFeedOverride {
  return feed.kind === 'gitee' || feed.kind === 'gitcode'
}

/**
 * Whether a fixed feed configuration points at a GitHub public repository.
 * @param feed - Fixed feed settings.
 * @returns true for the GitHub release source.
 */
export function isGitHubFeed(feed: DesktopUpdateFeedConfiguration): feed is DesktopGitHubFeedOverride {
  return feed.kind === 'github'
}

/** Runtime metadata sampled for each feed YAML request. */
export interface DesktopFeedMetadata {
  readonly configVersion: DesktopUpdateConfigVersion
  readonly channel: DesktopUpdateChannel
  readonly channelSource: DesktopChannelSource
  readonly clientVersion: string
  readonly bundledDshVersion: string
  readonly platform?: NodeJS.Platform
  readonly arch?: string
}

type DiskPublishConfiguration = GenericProviderConfiguration | { readonly provider?: string } | null

type ConfigOnDisk = { readonly value: Promise<DiskPublishConfiguration> }

type DesktopProviderUpdater = {
  readonly app: { whenReady(): Promise<void> }
  clientPromise: Promise<GenericProvider | GiteeReleaseProvider | GitHubReleaseProvider> | null
  readonly configOnDisk: ConfigOnDisk
  readonly stagingUserIdPromise: { readonly value: Promise<string> }
  createProviderRuntimeOptions(): ProviderRuntimeOptions
  getUpdateInfoAndProvider(): Promise<{ info: unknown; provider: unknown }>
}

function diskGenericConfiguration(disk: DiskPublishConfiguration): GenericProviderConfiguration | undefined {
  if (disk === null || typeof disk !== 'object' || disk.provider !== 'generic' || !('url' in disk)) return undefined
  return disk
}

async function resolveFeedOverride(
  disk: Promise<DiskPublishConfiguration>,
  override: DesktopUpdateFeedConfiguration,
): Promise<GenericProviderConfiguration> {
  let onDisk: DiskPublishConfiguration = null
  try {
    onDisk = await disk
  } catch (_missingAppUpdateConfig) {
    // A business branch can enable updates from config/yuanshu.json without packaging app-update.yml.
  }
  const diskConfiguration = diskGenericConfiguration(onDisk)
  const releaseHost = override.kind === 'gitcode' ? 'gitcode.com' : 'gitee.com'
  const url = isGiteeFeed(override)
    ? `https://${releaseHost}/${override.owner}/${override.repo}/`
    : isGitHubFeed(override) ? `https://github.com/${override.owner}/${override.repo}/` : override.url
  return {
    ...diskConfiguration,
    provider: 'generic',
    url,
    channel: override.channel,
    updaterCacheDirName: diskConfiguration?.updaterCacheDirName ?? override.updaterCacheDirName,
  }
}

/**
 * Map a Node platform name to the Desktop feed wire identifier.
 * @param platform - Host OS identifier, defaulting to process.platform.
 * @returns Wire platform string for feed metadata headers.
 */
export function resolveDesktopFeedPlatform(platform: NodeJS.Platform = process.platform): DesktopFeedPlatform {
  if (platform === 'darwin') return 'desktop-mac'
  if (platform === 'win32') return 'desktop-win'
  if (platform === 'linux') return 'desktop-linux'
  throw new Error(`desktop update: unsupported feed platform ${platform}`)
}

/**
 * Validate a CPU architecture name for Desktop feed metadata headers.
 * @param arch - Host CPU architecture, defaulting to process.arch.
 * @returns Validated Desktop feed architecture.
 */
export function resolveDesktopFeedArch(arch: string = process.arch): DesktopFeedArch {
  if (arch === 'arm64' || arch === 'x64') return arch
  throw new Error(`desktop update: unsupported feed architecture ${arch}`)
}

/**
 * Build non-secret source-identification headers for feed YAML queries.
 * @param metadata - Current shell channel, config generation, version, and platform identity.
 * @param deviceId - Persistent staging UUID from `.updaterId`.
 * @returns Header map attached exclusively to `.yml` metadata requests.
 */
export function buildDesktopFeedHeaders(
  metadata: DesktopFeedMetadata,
  deviceId: string,
): Record<string, string> {
  return {
    'x-dsh-config-version': metadata.configVersion,
    'x-client-update-channel': metadata.channel,
    'x-client-channel-source': metadata.channelSource,
    'x-client-version': metadata.clientVersion,
    'x-client-bundled-dsh-version': metadata.bundledDshVersion,
    'x-client-platform': resolveDesktopFeedPlatform(metadata.platform),
    'x-client-arch': resolveDesktopFeedArch(metadata.arch),
    'x-client-device-id': deviceId,
  }
}

/** Sends source-identification headers on `.yml` requests while leaving binary downloads header-clean. */
export class DesktopUpdateProvider extends GenericProvider {
  /**
   * @param configuration - Generic feed URL and optional default channel from app-update.yml.
   * @param updater - Owning Electron AppUpdater instance.
   * @param runtimeOptions - Executor and range-request options from AppUpdater.
   * @param readMetadata - Samples current channel, unlock source, and config generation per check.
   * @param readDeviceId - Resolves the persistent `.updaterId` staging UUID.
   */
  constructor(
    configuration: GenericProviderConfiguration,
    updater: AppUpdater,
    runtimeOptions: ProviderRuntimeOptions,
    private readonly readMetadata: () => DesktopFeedMetadata,
    private readonly readDeviceId: () => Promise<string>,
  ) {
    super(configuration, updater, runtimeOptions)
  }

  protected override async httpRequest(
    url: URL,
    headers?: OutgoingHttpHeaders | null,
    cancellationToken?: UpdateCheckResult['cancellationToken'],
  ): Promise<string | null> {
    const deviceId = await this.readDeviceId()
    const feedHeaders = buildDesktopFeedHeaders(this.readMetadata(), deviceId)
    return super.httpRequest(url, { ...headers, ...feedHeaders }, cancellationToken)
  }
}

/**
 * Install DesktopUpdateProvider on an AppUpdater without reading app-update.yml until an active check runs.
 * @param updater - Target AppUpdater whose httpExecutor is already configured.
 * @param readMetadata - Samples current channel, unlock source, and config generation per check.
 * @param feedOverride - Optional fixed feed settings that replace the packaged app-update.yml URL.
 */
export function installDesktopUpdateProvider(
  updater: AppUpdater,
  readMetadata: () => DesktopFeedMetadata,
  feedOverride?: DesktopUpdateFeedConfiguration,
): void {
  // electron-updater declares clientPromise and runtime option construction private on AppUpdater.
  const owner = updater as object as DesktopProviderUpdater
  if (feedOverride !== undefined && !isGiteeFeed(feedOverride) && !isGitHubFeed(feedOverride)) {
    const original = owner.configOnDisk
    let resolved: Promise<DiskPublishConfiguration> | undefined
    const configOnDisk: ConfigOnDisk = {
      get value() {
        resolved ??= resolveFeedOverride(original.value, feedOverride)
        return resolved
      },
    }
    Object.defineProperty(owner, 'configOnDisk', { configurable: true, value: configOnDisk })
  }
  const create = (configuration: DiskPublishConfiguration): DesktopUpdateProvider => {
    if (configuration === null || configuration.provider !== 'generic' || !('url' in configuration)) {
      throw new Error(`desktop update: expected generic provider, got ${String(configuration?.provider)}`)
    }
    return new DesktopUpdateProvider(
      configuration,
      updater,
      owner.createProviderRuntimeOptions(),
      readMetadata,
      () => owner.stagingUserIdPromise.value,
    )
  }
  const baseGetUpdateInfoAndProvider = owner.getUpdateInfoAndProvider.bind(owner)
  owner.getUpdateInfoAndProvider = async () => {
    await owner.app.whenReady()
    if (owner.clientPromise === null) {
      const runtimeOptions = owner.createProviderRuntimeOptions()
      owner.clientPromise = feedOverride !== undefined && isGiteeFeed(feedOverride)
        ? Promise.resolve(new GiteeReleaseProvider(feedOverride, runtimeOptions))
        : feedOverride !== undefined && isGitHubFeed(feedOverride)
          ? Promise.resolve(new GitHubReleaseProvider(feedOverride, runtimeOptions))
          : owner.configOnDisk.value.then(create, (error: unknown) => {
            owner.clientPromise = null
            throw error
          })
    }
    return baseGetUpdateInfoAndProvider()
  }
}
