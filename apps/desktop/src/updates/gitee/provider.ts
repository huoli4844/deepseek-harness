/** Gitee public repository release feed for Desktop software updates. */
import { Provider } from 'electron-updater/out/providers/Provider.js'
import type { ProviderPlatform, ProviderRuntimeOptions } from 'electron-updater/out/providers/Provider.js'
import type { ResolvedUpdateFileInfo, UpdateInfo } from 'electron-updater/out/types.js'
import type { DesktopUpdateChannel } from '../../update-channel.ts'
import {
  createReleaseUpdateInfo, decodeReleaseSplitUrl, encodeReleaseSplitUrl, groupReleaseAssets, parseReleaseVersion,
  RELEASE_SPLIT_SCHEME, selectRelease,
  type ReleaseFeedAsset, type ReleaseFeedRelease, type ReleaseSplitDownload, type SelectedReleaseFeed,
} from '../release-feed.ts'

const GITEE_API_ORIGIN = 'https://gitee.com'
const GITCODE_WEB_API_ORIGIN = 'https://web-api.gitcode.com'
const RELEASES_PATH = '/api/v5/repos'
const PAGE_SIZE = 100
const MAX_RELEASE_PAGES = 5

/** Custom URL scheme whose download is assembled from ordered Gitee asset parts. */
export const GITEE_SPLIT_SCHEME = RELEASE_SPLIT_SCHEME

/** Decoded split download descriptor carried by a custom asset URL. */
export type GiteeSplitDownload = ReleaseSplitDownload

/** Validated Gitee repository coordinates used to query public releases. */
export interface GiteeRepository {
  readonly owner: string
  readonly repo: string
}

/** Gitee 或 GitCode 公开 Release 源设置，由 Desktop 更新器共用。 */
export interface GiteeFeedConfig extends GiteeRepository {
  readonly channel: DesktopUpdateChannel
  /** 公开 Release API 根地址；Gitee 缺省使用 https://gitee.com，GitCode 使用 https://api.gitcode.com。 */
  readonly apiOrigin?: string
  /** 更新源服务类型，用于区分 GitCode 与 Gitee 并生成对应错误提示。 */
  readonly kind?: 'gitee' | 'gitcode'
}

/** One downloadable Gitee release asset. */
export type GiteeReleaseAsset = ReleaseFeedAsset

/** One release entry returned by the Gitee public API. */
export type GiteeRelease = ReleaseFeedRelease

/** Selected release and compatible platform installer asset. */
export type SelectedGiteeRelease = SelectedReleaseFeed

export {
  createReleaseUpdateInfo as createGiteeUpdateInfo,
  decodeReleaseSplitUrl as decodeGiteeSplitUrl,
  encodeReleaseSplitUrl as encodeGiteeSplitUrl,
  groupReleaseAssets as groupGiteeReleaseAssets,
  parseReleaseVersion as parseGiteeReleaseVersion,
  selectRelease as selectGiteeRelease,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function normalizeAssetName(rawName: unknown, url: string): string | undefined {
  if (typeof rawName === 'string' && rawName.trim() !== '') return rawName.trim()
  try {
    const segments = new URL(url).pathname.split('/').filter(Boolean)
    const last = segments.at(-1)
    return last === undefined ? undefined : decodeURIComponent(last)
  } catch (_invalidAssetUrl) {
    return undefined
  }
}

function parseGiteeRelease(value: unknown): GiteeRelease | undefined {
  if (!isRecord(value)) return undefined
  const tag = typeof value.tag_name === 'string' && value.tag_name.trim() !== ''
    ? value.tag_name.trim()
    : typeof value.name === 'string' && value.name.trim() !== '' ? value.name.trim() : undefined
  if (tag === undefined) return undefined
  const assets: GiteeReleaseAsset[] = []
  if (Array.isArray(value.assets)) {
    for (const entry of value.assets) {
      if (!isRecord(entry)) continue
      const url = typeof entry.browser_download_url === 'string' ? entry.browser_download_url.trim() : ''
      if (!/^https?:\/\//iu.test(url)) continue
      const name = normalizeAssetName(entry.name, url)
      if (name !== undefined) assets.push({ name, url })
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

/** 解析 GitCode 前端发布页使用的 v2 Release 响应，读取附件链接列表。 */
function parseGitCodeWebRelease(value: unknown): GiteeRelease | undefined {
  if (!isRecord(value)) return undefined
  const tag = typeof value.tag_name === 'string' ? value.tag_name.trim() : ''
  if (tag === '') return undefined
  const assets: GiteeReleaseAsset[] = []
  const assetsRecord = isRecord(value.assets) ? value.assets : undefined
  if (assetsRecord !== undefined && Array.isArray(assetsRecord.links)) {
    for (const entry of assetsRecord.links) {
      if (!isRecord(entry)) continue
      const url = typeof entry.url === 'string' ? entry.url.trim() : ''
      if (!/^https?:\/\//iu.test(url)) continue
      const name = normalizeAssetName(entry.name, url)
      if (name !== undefined) assets.push({ name, url })
    }
  }
  const createdAt = typeof value.created_at === 'string' && !Number.isNaN(Date.parse(value.created_at))
    ? value.created_at : new Date(0).toISOString()
  return {
    tag,
    ...(typeof value.name === 'string' && value.name.trim() !== '' ? { name: value.name.trim() } : {}),
    ...(typeof value.description === 'string' ? { body: value.description } : {}),
    prerelease: value.prerelease === true,
    createdAt,
    assets,
  }
}

/** electron-updater provider that reads the public releases of one Gitee repository. */
export class GiteeReleaseProvider extends Provider<UpdateInfo> {
  private readonly platform: ProviderPlatform
  private readonly arch: string

  /**
   * @param feed - Gitee repository and selected update channel.
   * @param runtimeOptions - Executor and range-request options from AppUpdater.
   * @param platform - Host platform override for tests; defaults to the runtime platform.
   * @param arch - Host architecture override for tests; defaults to process.arch.
   */
  constructor(
    private readonly feed: GiteeFeedConfig,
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
      throw new Error(`${this.serviceName} update: ${this.feed.owner}/${this.feed.repo} has no compatible release installer for ${this.platform}-${this.arch}`)
    }
    return createReleaseUpdateInfo(selected)
  }

  /**
   * Resolve installer URLs from the generated update metadata.
   * @param updateInfo - Update metadata returned by {@link getLatestVersion}.
   * @returns Installer URLs accepted by electron-updater's downloader.
   */
  resolveFiles(updateInfo: UpdateInfo): ResolvedUpdateFileInfo[] {
    return updateInfo.files.map((file) => {
      let url: URL
      try {
        url = new URL(file.url)
      } catch (_invalidReleaseAssetUrl) {
        throw new Error(`${this.serviceName} update: invalid release asset URL ${file.url}`)
      }
      if (url.protocol !== 'https:' && url.protocol !== 'http:') {
        if (url.protocol !== GITEE_SPLIT_SCHEME || decodeReleaseSplitUrl(url) === undefined) {
          throw new Error(`${this.serviceName} update: unsupported release asset protocol ${url.protocol}`)
        }
      }
      return { url, info: file }
    })
  }

  private get serviceName(): string {
    return this.feed.kind === 'gitcode' ? 'gitcode' : 'gitee'
  }

  private async readReleases(): Promise<GiteeRelease[]> {
    if (this.feed.kind !== 'gitcode') return this.readGiteeApiReleases()
    try {
      return await this.readGiteeApiReleases()
    } catch (_legacyApiFailure) {
      // GitCode v5 匿名接口会返回 429 限流，回退到其发布页使用的 v2 接口。
      return await this.readGitCodeWebReleases()
    }
  }

  private async readGiteeApiReleases(): Promise<GiteeRelease[]> {
    const releases: GiteeRelease[] = []
    const apiOrigin = this.feed.apiOrigin ?? GITEE_API_ORIGIN
    for (let page = 1; page <= MAX_RELEASE_PAGES; page += 1) {
      const url = new URL(`${RELEASES_PATH}/${encodeURIComponent(this.feed.owner)}/${encodeURIComponent(this.feed.repo)}/releases`, apiOrigin)
      url.searchParams.set('per_page', String(PAGE_SIZE))
      url.searchParams.set('page', String(page))
      const text = await this.httpRequest(url, { accept: 'application/json' })
      if (text === null) throw new Error(`${this.serviceName} update: empty release response`)
      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch (_invalidReleaseJson) {
        throw new Error(`${this.serviceName} update: release response is not valid JSON`)
      }
      if (!Array.isArray(parsed)) throw new Error(`${this.serviceName} update: release response must be an array`)
      for (const entry of parsed) {
        const release = parseGiteeRelease(entry)
        if (release !== undefined) releases.push(release)
      }
      if (parsed.length < PAGE_SIZE) break
    }
    return releases
  }

  private async readGitCodeWebReleases(): Promise<GiteeRelease[]> {
    const releases: GiteeRelease[] = []
    const project = encodeURIComponent(`${this.feed.owner}/${this.feed.repo}`)
    for (let page = 1; page <= MAX_RELEASE_PAGES; page += 1) {
      const url = new URL(`/api/v2/projects/${project}/releases`, GITCODE_WEB_API_ORIGIN)
      url.searchParams.set('page_num', String(page))
      url.searchParams.set('page_size', String(PAGE_SIZE))
      const text = await this.httpRequest(url, { accept: 'application/json' })
      if (text === null) throw new Error('gitcode update: empty release response')
      let parsed: unknown
      try {
        parsed = JSON.parse(text)
      } catch (_invalidReleaseJson) {
        throw new Error('gitcode update: release response is not valid JSON')
      }
      if (!isRecord(parsed) || !Array.isArray(parsed.content)) {
        throw new Error('gitcode update: release response must contain content')
      }
      for (const entry of parsed.content) {
        const release = parseGitCodeWebRelease(entry)
        if (release !== undefined) releases.push(release)
      }
      const pageCount = typeof parsed.page_count === 'number' ? parsed.page_count : undefined
      if (parsed.content.length < PAGE_SIZE || (pageCount !== undefined && page >= pageCount)) break
    }
    return releases
  }
}
