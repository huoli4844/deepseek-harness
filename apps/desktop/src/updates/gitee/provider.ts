/** Gitee public repository release feed for Desktop software updates. */
import semver from 'semver'
import { Provider } from 'electron-updater/out/providers/Provider.js'
import type { ProviderPlatform, ProviderRuntimeOptions } from 'electron-updater/out/providers/Provider.js'
import type { ResolvedUpdateFileInfo, UpdateFileInfo, UpdateInfo } from 'electron-updater/out/types.js'
import type { DesktopUpdateChannel } from '../../update-channel.ts'

const GITEE_API_ORIGIN = 'https://gitee.com'
const GITCODE_WEB_API_ORIGIN = 'https://web-api.gitcode.com'
const RELEASES_PATH = '/api/v5/repos'
const PAGE_SIZE = 100
const MAX_RELEASE_PAGES = 5
/** Custom URL scheme whose download is assembled from ordered Gitee asset parts. */
export const GITEE_SPLIT_SCHEME = 'dsh-gitee-split:'

/** Decoded split download descriptor carried by a custom asset URL. */
export interface GiteeSplitDownload {
  readonly name: string
  readonly parts: readonly string[]
}

/**
 * Encode ordered asset part URLs into one logical download URL.
 * @param name - Logical installer name, preserving the platform extension.
 * @param parts - Ordered public URLs of the asset parts.
 * @returns Custom-scheme URL consumed by the Desktop updater executor.
 */
export function encodeGiteeSplitUrl(name: string, parts: readonly string[]): string {
  const encoded = Buffer.from(JSON.stringify(parts), 'utf8').toString('base64url')
  return `${GITEE_SPLIT_SCHEME}//gitee.invalid/${encodeURIComponent(name)}?parts=${encoded}`
}

/**
 * Decode a split asset URL produced by {@link encodeGiteeSplitUrl}.
 * @param url - Asset URL seen by electron-updater.
 * @returns Split download descriptor, or undefined for non-split or malformed URLs.
 */
export function decodeGiteeSplitUrl(url: URL): GiteeSplitDownload | undefined {
  if (url.protocol !== GITEE_SPLIT_SCHEME) return undefined
  const encoded = url.searchParams.get('parts')
  if (encoded === null || encoded === '') return undefined
  let parsed: unknown
  try {
    parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'))
  } catch (_invalidSplitUrl) {
    return undefined
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return undefined
  const parts: string[] = []
  for (const part of parsed) {
    if (typeof part !== 'string') return undefined
    if (!/^https?:\/\//iu.test(part)) return undefined
    parts.push(part)
  }
  let name: string
  try {
    name = decodeURIComponent(url.pathname.replace(/^\/+/u, ''))
  } catch (_invalidEncodedName) {
    return undefined
  }
  if (name === '') return undefined
  return { name, parts }
}

function parseSplitAssetName(name: string): { readonly baseName: string; readonly part: number } | undefined {
  for (const pattern of [/^(.*)\.part(\d+)$/iu, /^(.*)\.(\d{3,})$/u]) {
    const match = pattern.exec(name)
    if (match === null) continue
    const baseName = match[1]
    const part = Number(match[2])
    if (baseName !== undefined && baseName !== '' && Number.isSafeInteger(part) && part >= 1) return { baseName, part }
  }
  return undefined
}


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
export interface GiteeReleaseAsset {
  readonly name: string
  readonly url: string
  /** Ordered public part URLs when a split release asset was combined into one logical installer. */
  readonly parts?: readonly string[]
}

/** One release entry returned by the Gitee public API. */
export interface GiteeRelease {
  readonly tag: string
  readonly name?: string
  readonly body?: string
  readonly prerelease: boolean
  readonly createdAt: string
  readonly assets: readonly GiteeReleaseAsset[]
}

/** Selected release and compatible platform installer asset. */
export interface SelectedGiteeRelease {
  readonly release: GiteeRelease
  readonly version: string
  readonly asset: GiteeReleaseAsset
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Normalize a Gitee release tag such as `v0.3.0-rc.5` to a SemVer version.
 * @param tag - Release tag or name.
 * @returns The normalized SemVer version, or undefined when no valid version is present.
 */
export function parseGiteeReleaseVersion(tag: string): string | undefined {
  const direct = semver.valid(tag.trim().replace(/^v/iu, ''))
  if (direct !== null) return direct
  const match = /(?:^|[^\d])(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)/u.exec(tag)
  const candidate = match?.[1]
  return candidate === undefined ? undefined : (semver.valid(candidate) ?? undefined)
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

/**
 * Combine split parts such as `app.zip.001`…`app.zip.003` or `app.zip.part1`…`app.zip.part3`
 * into one logical installer asset with a custom-scheme download URL.
 * @param assets - Raw release assets.
 * @returns Direct and assembled logical assets; incomplete or non-contiguous groups are ignored.
 */
export function groupGiteeReleaseAssets(assets: readonly GiteeReleaseAsset[]): GiteeReleaseAsset[] {
  const direct: GiteeReleaseAsset[] = []
  const splitGroups = new Map<string, Array<{ readonly part: number; readonly asset: GiteeReleaseAsset }>>()
  for (const asset of assets) {
    const split = parseSplitAssetName(asset.name)
    if (split === undefined) {
      direct.push(asset)
      continue
    }
    const group = splitGroups.get(split.baseName) ?? []
    group.push({ part: split.part, asset })
    splitGroups.set(split.baseName, group)
  }
  for (const [baseName, group] of splitGroups) {
    group.sort((left, right) => left.part - right.part)
    const contiguous = group.every((entry, index) => entry.part === index + 1)
    if (!contiguous) continue
    const parts = group.map(entry => entry.asset.url)
    direct.push({ name: baseName, url: encodeGiteeSplitUrl(baseName, parts), parts })
  }
  return direct
}

/**
 * Select the installer asset matching the current platform and architecture.
 * @param assets - Release assets to inspect; split parts are assembled into logical assets.
 * @param platform - Host platform.
 * @param arch - Host CPU architecture.
 * @returns The best matching installer asset, or undefined when none is compatible.
 */
export function selectGiteeReleaseAsset(
  assets: readonly GiteeReleaseAsset[],
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): GiteeReleaseAsset | undefined {
  const extension = platform === 'darwin' ? '.zip' : platform === 'win32' ? '.exe' : platform === 'linux' ? '.appimage' : undefined
  if (extension === undefined) return undefined
  const archTokens = arch === 'arm64' ? ['arm64', 'aarch64'] : arch === 'x64' ? ['x64', 'amd64'] : []
  const otherTokens = arch === 'arm64' ? ['x64', 'amd64'] : arch === 'x64' ? ['arm64', 'aarch64'] : []
  const platformTokens = platform === 'darwin' ? ['mac', 'macos'] : platform === 'win32' ? ['win'] : ['linux']
  let selected: GiteeReleaseAsset | undefined
  let bestScore = 0
  for (const asset of groupGiteeReleaseAssets(assets)) {
    const lower = asset.name.toLowerCase()
    if (!lower.endsWith(extension) || lower.includes('.blockmap')) continue
    const hasArch = archTokens.some(token => lower.includes(token))
    const hasOtherArch = otherTokens.some(token => lower.includes(token))
    if (hasOtherArch && !hasArch) continue
    const score = 1 + (hasArch ? 4 : 0) + (platformTokens.some(token => lower.includes(token)) ? 1 : 0)
    if (score > bestScore) {
      selected = asset
      bestScore = score
    }
  }
  return selected
}

/**
 * Choose the highest SemVer release that contains an installer for the host platform.
 * @param releases - Parsed Gitee releases.
 * @param options - Host platform, architecture, and update channel.
 * @returns The highest eligible release and asset, or undefined when none is available.
 */
export function selectGiteeRelease(
  releases: readonly GiteeRelease[],
  options: { readonly platform?: NodeJS.Platform; readonly arch?: string; readonly channel?: DesktopUpdateChannel } = {},
): SelectedGiteeRelease | undefined {
  let selected: SelectedGiteeRelease | undefined
  for (const release of releases) {
    const version = parseGiteeReleaseVersion(release.tag)
    if (version === undefined) continue
    const asset = selectGiteeReleaseAsset(release.assets, options.platform, options.arch)
    if (asset === undefined) continue
    if (selected === undefined || semver.gt(version, selected.version)) selected = { release, version, asset }
  }
  return selected
}

function unverifiedFileInfo(url: string): UpdateFileInfo {
  // Gitee public release assets expose no checksum; electron-updater skips checksum verification when sha512 is absent.
  return { url, sha512: undefined as never }
}

/**
 * Build the electron-updater update metadata from one selected Gitee release.
 * @param selected - Selected release, normalized version, and installer asset.
 * @returns Electron updater update information with the release description as release notes.
 */
export function createGiteeUpdateInfo(selected: SelectedGiteeRelease): UpdateInfo {
  const notes = selected.release.body?.trim()
  return {
    version: selected.version,
    files: [unverifiedFileInfo(selected.asset.url)],
    // oxlint-disable-next-line typescript/no-deprecated -- UpdateInfo requires legacy fields; files carries the asset.
    path: selected.asset.url,
    // oxlint-disable-next-line typescript/no-deprecated -- UpdateInfo requires legacy fields; files carries the asset.
    sha512: '',
    releaseName: selected.release.name ?? selected.release.tag,
    ...(notes === undefined || notes === '' ? {} : { releaseNotes: notes }),
    releaseDate: selected.release.createdAt,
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
    const selected = selectGiteeRelease(releases, { platform: this.platform, arch: this.arch, channel: this.feed.channel })
    if (selected === undefined) {
      throw new Error(`${this.serviceName} update: ${this.feed.owner}/${this.feed.repo} has no compatible release installer for ${this.platform}-${this.arch}`)
    }
    return createGiteeUpdateInfo(selected)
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
        if (url.protocol !== GITEE_SPLIT_SCHEME || decodeGiteeSplitUrl(url) === undefined) {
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
