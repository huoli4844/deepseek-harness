/** Resolve the Desktop update source from the shipped YuanShu configuration. */
import type { YuanshuAppUpdateConfig, YuanshuAppUpdateUrls } from '@deepseek-ai/dsh-yuanshu-config'
import type { DesktopUpdateFeedConfiguration } from './updates/electron-updater/provider.ts'

/** Package-name suffix that electron-updater reads for one platform target. */
function updateTarget(platform: NodeJS.Platform, arch: string): string {
  if (platform !== 'darwin' && platform !== 'win32' && platform !== 'linux') {
    throw new Error(`desktop update: unsupported feed platform ${platform}`)
  }
  if (arch !== 'arm64' && arch !== 'x64') throw new Error(`desktop update: unsupported feed architecture ${arch}`)
  const os = platform === 'darwin' ? 'mac' : platform === 'win32' ? 'win' : 'linux'
  return `${os}-${arch}`
}

const GITCODE_API_ORIGIN = 'https://api.gitcode.com'

function parseRepository(raw: string, hostnames: readonly string[]): { readonly owner: string; readonly repo: string } | undefined {
  let url: URL
  try {
    url = new URL(raw)
  } catch (_invalidUpdateUrl) {
    return undefined
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined
  if (!hostnames.includes(url.hostname)) return undefined
  const segments = url.pathname.split('/').filter(segment => segment !== '')
  const owner = segments[0]
  const repo = segments[1]?.replace(/\.git$/u, '')
  if (owner === undefined || repo === undefined) return undefined
  if (!/^[A-Za-z0-9_.-]+$/u.test(owner) || !/^[A-Za-z0-9_.-]+$/u.test(repo)) return undefined
  return { owner, repo }
}

/**
 * Parse a Gitee public repository URL into its repository coordinates.
 * @param raw - Configured update URL.
 * @returns Repository owner and name when the URL points at gitee.com.
 */
export function parseGiteeRepository(raw: string): { readonly owner: string; readonly repo: string } | undefined {
  return parseRepository(raw, ['gitee.com', 'www.gitee.com'])
}

/**
 * Parse a GitCode public repository URL into its repository coordinates.
 * @param raw - Configured update URL.
 * @returns Repository owner and name when the URL points at gitcode.com.
 */
export function parseGitCodeRepository(raw: string): { readonly owner: string; readonly repo: string } | undefined {
  return parseRepository(raw, ['gitcode.com', 'www.gitcode.com'])
}

/**
 * Parse a GitHub public repository URL into its repository coordinates.
 * @param raw - Configured update URL.
 * @returns Repository owner and name when the URL points at github.com.
 */
export function parseGitHubRepository(raw: string): { readonly owner: string; readonly repo: string } | undefined {
  return parseRepository(raw, ['github.com', 'www.github.com'])
}

/**
 * Build one fixed update source from `config/yuanshu.json`.
 * A Gitee, GitCode, or GitHub repository URL reads public releases and uses the release description as release notes.
 * Other URLs are the generic update root shared by every target and receive the target directory
 * unless they already name one, matching the publisher feed layout.
 * @param config - Validated `appUpdate` configuration.
 * @param platform - Target Node platform; defaults to the running process.
 * @param arch - Target CPU architecture; defaults to the running process.
 * @returns Fixed update source settings, or undefined when `appUpdate.url` is empty.
 */
export function resolveYuanshuUpdateFeed(
  config: Pick<YuanshuAppUpdateConfig, 'url' | 'channel'> & { readonly urls?: YuanshuAppUpdateUrls },
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): DesktopUpdateFeedConfiguration | undefined {
  const platformKey = platform === 'darwin' ? 'mac' : platform === 'win32' ? 'win' : platform === 'linux' ? 'linux' : undefined
  const platformUrl = platformKey === undefined ? undefined : config.urls?.[platformKey]?.trim()
  const configured = platformUrl !== undefined && platformUrl !== '' ? platformUrl : config.url.trim()
  if (configured === '') return undefined
  const gitee = parseGiteeRepository(configured)
  if (gitee !== undefined) {
    return {
      kind: 'gitee',
      owner: gitee.owner,
      repo: gitee.repo,
      channel: config.channel,
      updaterCacheDirName: 'yuanshu-desktop-updater',
    }
  }
  const gitcode = parseGitCodeRepository(configured)
  if (gitcode !== undefined) {
    return {
      kind: 'gitcode',
      owner: gitcode.owner,
      repo: gitcode.repo,
      apiOrigin: GITCODE_API_ORIGIN,
      channel: config.channel,
      updaterCacheDirName: 'yuanshu-desktop-updater',
    }
  }
  const github = parseGitHubRepository(configured)
  if (github !== undefined) {
    return {
      kind: 'github',
      owner: github.owner,
      repo: github.repo,
      channel: config.channel,
      updaterCacheDirName: 'yuanshu-desktop-updater',
    }
  }
  const target = updateTarget(platform, arch)
  const base = configured.replace(/\/+$/u, '')
  const segments = new URL(base).pathname.split('/').filter(segment => segment !== '')
  const url = segments.at(-1) === target ? `${base}/` : `${base}/${target}/`
  return { url, channel: config.channel, updaterCacheDirName: 'yuanshu-desktop-updater' }
}
