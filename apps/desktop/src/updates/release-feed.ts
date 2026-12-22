/** Shared public-release feed selection for Desktop update sources such as Gitee and GitHub. */
import semver from 'semver'
import type { ResolvedUpdateFileInfo, UpdateFileInfo, UpdateInfo } from 'electron-updater/out/types.js'
import type { DesktopUpdateChannel } from '../update-channel.ts'

/** Custom URL scheme whose download is assembled from ordered public release asset parts. */
export const RELEASE_SPLIT_SCHEME = 'dsh-gitee-split:'

/** Decoded split download descriptor carried by a custom asset URL. */
export interface ReleaseSplitDownload {
  readonly name: string
  readonly parts: readonly string[]
}

/** One downloadable public release asset. */
export interface ReleaseFeedAsset {
  readonly name: string
  readonly url: string
  /** Ordered public part URLs when split release assets were combined into one logical installer. */
  readonly parts?: readonly string[]
}

/** One release entry returned by a public release API. */
export interface ReleaseFeedRelease {
  readonly tag: string
  readonly name?: string
  readonly body?: string
  readonly prerelease: boolean
  readonly createdAt: string
  readonly assets: readonly ReleaseFeedAsset[]
}

/** Selected release and compatible platform installer asset. */
export interface SelectedReleaseFeed {
  readonly release: ReleaseFeedRelease
  readonly version: string
  readonly asset: ReleaseFeedAsset
}

/**
 * Encode ordered asset part URLs into one logical download URL.
 * @param name - Logical installer name, preserving the platform extension.
 * @param parts - Ordered public URLs of the asset parts.
 * @returns Custom-scheme URL consumed by the Desktop updater executor.
 */
export function encodeReleaseSplitUrl(name: string, parts: readonly string[]): string {
  const encoded = Buffer.from(JSON.stringify(parts), 'utf8').toString('base64url')
  return `${RELEASE_SPLIT_SCHEME}//release.invalid/${encodeURIComponent(name)}?parts=${encoded}`
}

/**
 * Decode a split asset URL produced by {@link encodeReleaseSplitUrl}.
 * @param url - Asset URL seen by electron-updater.
 * @returns Split download descriptor, or undefined for non-split or malformed URLs.
 */
export function decodeReleaseSplitUrl(url: URL): ReleaseSplitDownload | undefined {
  if (url.protocol !== RELEASE_SPLIT_SCHEME) return undefined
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

/**
 * Normalize a release tag such as `v0.3.0-rc.5` to a SemVer version.
 * @param tag - Release tag or name.
 * @returns The normalized SemVer version, or undefined when no valid version is present.
 */
export function parseReleaseVersion(tag: string): string | undefined {
  const direct = semver.valid(tag.trim().replace(/^v/iu, ''))
  if (direct !== null) return direct
  const match = /(?:^|[^\d])(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)/u.exec(tag)
  const candidate = match?.[1]
  return candidate === undefined ? undefined : (semver.valid(candidate) ?? undefined)
}

/**
 * Combine split parts such as `app.zip.001`…`app.zip.003` or `app.zip.part1`…`app.zip.part3`
 * into one logical installer asset with a custom-scheme download URL.
 * @param assets - Raw release assets.
 * @returns Direct and assembled logical assets; incomplete or non-contiguous groups are ignored.
 */
export function groupReleaseAssets(assets: readonly ReleaseFeedAsset[]): ReleaseFeedAsset[] {
  const direct: ReleaseFeedAsset[] = []
  const splitGroups = new Map<string, Array<{ readonly part: number; readonly asset: ReleaseFeedAsset }>>()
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
    direct.push({ name: baseName, url: encodeReleaseSplitUrl(baseName, parts), parts })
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
export function selectReleaseAsset(
  assets: readonly ReleaseFeedAsset[],
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): ReleaseFeedAsset | undefined {
  const extension = platform === 'darwin' ? '.zip' : platform === 'win32' ? '.exe' : platform === 'linux' ? '.appimage' : undefined
  if (extension === undefined) return undefined
  const archTokens = arch === 'arm64' ? ['arm64', 'aarch64'] : arch === 'x64' ? ['x64', 'amd64'] : []
  const otherTokens = arch === 'arm64' ? ['x64', 'amd64'] : arch === 'x64' ? ['arm64', 'aarch64'] : []
  const platformTokens = platform === 'darwin' ? ['mac', 'macos'] : platform === 'win32' ? ['win'] : ['linux']
  let selected: ReleaseFeedAsset | undefined
  let bestScore = 0
  for (const asset of groupReleaseAssets(assets)) {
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
 * @param releases - Parsed public releases.
 * @param options - Host platform, architecture, and update channel.
 * @returns The highest eligible release and asset, or undefined when none is available.
 */
export function selectRelease(
  releases: readonly ReleaseFeedRelease[],
  options: { readonly platform?: NodeJS.Platform; readonly arch?: string; readonly channel?: DesktopUpdateChannel } = {},
): SelectedReleaseFeed | undefined {
  let selected: SelectedReleaseFeed | undefined
  for (const release of releases) {
    const version = parseReleaseVersion(release.tag)
    if (version === undefined) continue
    const asset = selectReleaseAsset(release.assets, options.platform, options.arch)
    if (asset === undefined) continue
    if (selected === undefined || semver.gt(version, selected.version)) selected = { release, version, asset }
  }
  return selected
}

function unverifiedFileInfo(url: string): UpdateFileInfo {
  // Public release assets expose no checksum; electron-updater skips checksum verification when sha512 is absent.
  return { url, sha512: undefined as never }
}

/**
 * Build electron-updater update metadata from one selected public release.
 * @param selected - Selected release, normalized version, and installer asset.
 * @returns Electron updater update information with the release description as release notes.
 */
export function createReleaseUpdateInfo(selected: SelectedReleaseFeed): UpdateInfo {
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

/**
 * Resolve installer URLs from generated public-release update metadata.
 * @param updateInfo - Update metadata returned by a release provider.
 * @param source - Feed source name used in validation errors.
 * @returns Installer URLs accepted by electron-updater's downloader.
 */
export function resolveReleaseFiles(updateInfo: UpdateInfo, source: string): ResolvedUpdateFileInfo[] {
  return updateInfo.files.map((file) => {
    let url: URL
    try {
      url = new URL(file.url)
    } catch (_invalidReleaseAssetUrl) {
      throw new Error(`${source} update: invalid release asset URL ${file.url}`)
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') {
      if (url.protocol !== RELEASE_SPLIT_SCHEME || decodeReleaseSplitUrl(url) === undefined) {
        throw new Error(`${source} update: unsupported release asset protocol ${url.protocol}`)
      }
    }
    return { url, info: file }
  })
}
