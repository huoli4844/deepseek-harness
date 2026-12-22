/** GitHub public repository release feed for Desktop software updates. */
import { Provider } from 'electron-updater/out/providers/Provider.js'
import type { ProviderPlatform, ProviderRuntimeOptions } from 'electron-updater/out/providers/Provider.js'
import type { ResolvedUpdateFileInfo, UpdateInfo } from 'electron-updater/out/types.js'
import type { DesktopUpdateChannel } from '../../update-channel.ts'
import {
  createReleaseUpdateInfo, resolveReleaseFiles, selectRelease,
  type ReleaseFeedAsset, type ReleaseFeedRelease, type SelectedReleaseFeed,
} from '../release-feed.ts'

const GITHUB_API_ORIGIN = 'https://api.github.com'
const RELEASES_PATH = '/repos'
const PAGE_SIZE = 100
const MAX_RELEASE_PAGES = 5

/** Validated GitHub repository coordinates used to query public releases. */
export interface GitHubRepository {
  readonly owner: string
  readonly repo: string
}

/** GitHub feed settings shared with the Desktop updater. */
export interface GitHubFeedConfig extends GitHubRepository {
  readonly channel: DesktopUpdateChannel
}

/** One downloadable GitHub release asset. */
export type GitHubReleaseAsset = ReleaseFeedAsset

/** One release entry returned by the GitHub public API. */
export type GitHubRelease = ReleaseFeedRelease

/** Selected release and compatible platform installer asset. */
export type SelectedGitHubRelease = SelectedReleaseFeed

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseGitHubRelease(value: unknown): GitHubRelease | undefined {
  if (!isRecord(value)) return undefined
  const tag = typeof value.tag_name === 'string' && value.tag_name.trim() !== ''
    ? value.tag_name.trim()
    : typeof value.name === 'string' && value.name.trim() !== '' ? value.name.trim() : undefined
  if (tag === undefined) return undefined
  const assets: GitHubReleaseAsset[] = []
  if (Array.isArray(value.assets)) {
    for (const entry of value.assets) {
      if (!isRecord(entry)) continue
      const url = typeof entry.browser_download_url === 'string' ? entry.browser_download_url.trim() : ''
      const name = typeof entry.name === 'string' ? entry.name.trim() : ''
      if (!/^https?:\/\//iu.test(url) || name === '') continue
      assets.push({ name, url })
    }
  }
  const createdAt = typeof value.created_at === 'string' && !Number.isNaN(Date.parse(value.created_at))
    ? value.created_at : new Date(0).toISOString()
  return {
    tag,
    ...(typeof value.name === 'string' && value.name.trim() !== '' ? { name: value.name.trim() } : {}),
    ...(typeof value.body === 'string' ? { body: value.body } : {}),
    prerelease: value.prerelease === true,
    createdAt,
    assets,
  }
}

/** electron-updater provider that reads the public releases of one GitHub repository. */
export class GitHubReleaseProvider extends Provider<UpdateInfo> {
  private readonly platform: ProviderPlatform
  private readonly arch: string

  /**
   * @param feed - GitHub repository and selected update channel.
   * @param runtimeOptions - Executor and range-request options from AppUpdater.
   * @param platform - Host platform override for tests; defaults to the runtime platform.
   * @param arch - Host architecture override for tests; defaults to process.arch.
   */
  constructor(
    private readonly feed: GitHubFeedConfig,
    runtimeOptions: ProviderRuntimeOptions,
    platform: ProviderPlatform = runtimeOptions.platform,
    arch: string = process.arch,
  ) {
    super(runtimeOptions)
    this.platform = platform
    this.arch = arch
  }

  /** @returns Update metadata for the highest compatible release in the configured repository. */
  async getLatestVersion(): Promise<UpdateInfo> {
    const releases = await this.readReleases()
    const selected = selectRelease(releases, { platform: this.platform, arch: this.arch, channel: this.feed.channel })
    if (selected === undefined) {
      throw new Error(`github update: ${this.feed.owner}/${this.feed.repo} has no compatible release installer for ${this.platform}-${this.arch}`)
    }
    return createReleaseUpdateInfo(selected)
  }

  /**
   * Resolve installer URLs from the generated update metadata.
   * @param updateInfo - Update metadata returned by {@link getLatestVersion}.
   * @returns Installer URLs accepted by electron-updater's downloader.
   */
  resolveFiles(updateInfo: UpdateInfo): ResolvedUpdateFileInfo[] {
    return resolveReleaseFiles(updateInfo, 'github update')
  }

  private async readReleases(): Promise<GitHubRelease[]> {
    const releases: GitHubRelease[] = []
    for (let page = 1; page <= MAX_RELEASE_PAGES; page += 1) {
      const url = new URL(`${RELEASES_PATH}/${encodeURIComponent(this.feed.owner)}/${encodeURIComponent(this.feed.repo)}/releases`, GITHUB_API_ORIGIN)
      url.searchParams.set('per_page', String(PAGE_SIZE))
      url.searchParams.set('page', String(page))
      const text = await this.httpRequest(url, {
        accept: 'application/vnd.github+json',
        'user-agent': 'dsh-desktop-updater',
      })
      if (text === null) throw new Error('github update: empty release response')
      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch (_invalidReleaseJson) {
        throw new Error('github update: release response is not valid JSON')
      }
      if (!Array.isArray(parsed)) throw new Error('github update: release response must be an array')
      for (const entry of parsed) {
        const release = parseGitHubRelease(entry)
        if (release !== undefined) releases.push(release)
      }
      if (parsed.length < PAGE_SIZE) break
    }
    return releases
  }
}
