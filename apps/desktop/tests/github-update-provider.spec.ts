import { describe, expect, it, vi } from 'vitest'
import type { ElectronHttpExecutor } from 'electron-updater/out/electronHttpExecutor.js'
import { decodeReleaseSplitUrl, RELEASE_SPLIT_SCHEME } from '../src/updates/release-feed.ts'
import { GitHubReleaseProvider } from '../src/updates/github/provider.ts'

function release(tag: string, assets: Array<{ name: string; url?: string }>, body = '说明') {
  return {
    tag_name: tag,
    name: `Release ${tag}`,
    body,
    prerelease: false,
    created_at: '2026-12-19T00:00:00Z',
    assets: assets.map(asset => ({
      name: asset.name,
      browser_download_url: asset.url ?? `https://github.com/org/app/releases/download/${tag}/${asset.name}`,
    })),
  }
}

function providerWith(releases: unknown, platform: 'darwin' | 'win32' | 'linux' = 'darwin', arch = 'arm64', raw = false) {
  const captured: Array<{
    readonly path?: string | undefined
    readonly hostname?: string | undefined
    readonly headers?: Record<string, string> | undefined
  }> = []
  const executor = {
    request: vi.fn(async (options: { readonly path?: string; readonly hostname?: string; readonly headers?: Record<string, string> }) => {
      captured.push({ path: options.path, hostname: options.hostname, headers: options.headers })
      return raw ? String(releases) : JSON.stringify(releases)
    }),
  } as object as ElectronHttpExecutor
  const provider = new GitHubReleaseProvider(
    { owner: 'jasonhe0907', repo: 'yuanshu-workbench-updates-mac', channel: 'stable' },
    { isUseMultipleRangeRequest: false, platform, executor },
    platform,
    arch,
  )
  return { provider, captured }
}

describe('GitHub release update provider', () => {
  it('reads GitHub releases with API headers and selects the highest compatible installer', async () => {
    const { provider, captured } = providerWith([
      release('nightly', [{ name: 'deepseek-harness-0.3.0-mac-arm64.zip' }]),
      release('v0.3.0-rc.4', [{ name: 'deepseek-harness-0.3.0-rc.4-mac-arm64.zip' }]),
      release('v0.3.0-rc.5', [
        { name: 'deepseek-harness-0.3.0-rc.5-mac-x64.zip' },
        { name: 'deepseek-harness-0.3.0-rc.5-mac-arm64.zip' },
        { name: 'deepseek-harness-0.3.0-rc.5-mac-arm64.zip.blockmap' },
      ], '## 0.3.0-rc.5\n- 新增在线检查更新'),
    ])
    provider.setRequestHeaders({ accept: 'application/json' })
    const info = await provider.getLatestVersion()
    expect(info).toMatchObject({
      version: '0.3.0-rc.5',
      releaseName: 'Release v0.3.0-rc.5',
      releaseNotes: '## 0.3.0-rc.5\n- 新增在线检查更新',
      releaseDate: '2026-12-19T00:00:00Z',
    })
    const request = captured[0]
    expect(request?.hostname).toBe('api.github.com')
    expect(request?.path).toMatch(/^\/repos\/jasonhe0907\/yuanshu-workbench-updates-mac\/releases\?/u)
    expect(request?.path).toContain('per_page=100')
    expect(request?.headers).toMatchObject({
      accept: 'application/vnd.github+json',
      'user-agent': 'dsh-desktop-updater',
    })
    const files = provider.resolveFiles(info)
    expect(files).toHaveLength(1)
    expect(files[0]?.url.href)
      .toBe('https://github.com/org/app/releases/download/v0.3.0-rc.5/deepseek-harness-0.3.0-rc.5-mac-arm64.zip')
    expect(files[0]?.info.sha512).toBeUndefined()
  })

  it('selects the Windows x64 installer and ignores blockmaps and other architectures', async () => {
    const { provider } = providerWith([
      release('v0.3.0', [
        { name: 'deepseek-harness-0.3.0-win-x64.exe' },
        { name: 'deepseek-harness-0.3.0-win-x64.exe.blockmap' },
        { name: 'deepseek-harness-0.3.0-mac-arm64.zip' },
      ]),
    ], 'win32', 'x64')
    const info = await provider.getLatestVersion()
    expect(info.version).toBe('0.3.0')
    expect(provider.resolveFiles(info)[0]?.url.href)
      .toBe('https://github.com/org/app/releases/download/v0.3.0/deepseek-harness-0.3.0-win-x64.exe')
  })

  it('rejects invalid responses and repositories without a compatible installer', async () => {
    await expect(providerWith({ not: 'an array' }).provider.getLatestVersion()).rejects.toThrow(/must be an array/u)
    await expect(providerWith('not json', 'darwin', 'arm64', true).provider.getLatestVersion()).rejects.toThrow(/not valid JSON/u)
    await expect(providerWith([]).provider.getLatestVersion()).rejects.toThrow(/no compatible release installer/u)
    await expect(providerWith([release('v1.0.0', [{ name: 'deepseek-harness-1.0.0-mac-x64.zip' }])], 'darwin', 'arm64')
      .provider.getLatestVersion()).rejects.toThrow(/no compatible release installer/u)
  })

  it('combines split release assets into one logical installer in part order', async () => {
    const { provider } = providerWith([
      release('v0.4.0', [
        { name: 'deepseek-harness-0.4.0-win-x64.exe.003' },
        { name: 'deepseek-harness-0.4.0-win-x64.exe.001' },
        { name: 'deepseek-harness-0.4.0-win-x64.exe.002' },
      ]),
    ], 'win32', 'x64')
    const info = await provider.getLatestVersion()
    const files = provider.resolveFiles(info)
    expect(files[0]?.url.protocol).toBe(RELEASE_SPLIT_SCHEME)
    expect(files[0]?.url.pathname).toBe('/deepseek-harness-0.4.0-win-x64.exe')
    expect(decodeReleaseSplitUrl(files[0]!.url)?.parts).toEqual([
      'https://github.com/org/app/releases/download/v0.4.0/deepseek-harness-0.4.0-win-x64.exe.001',
      'https://github.com/org/app/releases/download/v0.4.0/deepseek-harness-0.4.0-win-x64.exe.002',
      'https://github.com/org/app/releases/download/v0.4.0/deepseek-harness-0.4.0-win-x64.exe.003',
    ])
  })
})
