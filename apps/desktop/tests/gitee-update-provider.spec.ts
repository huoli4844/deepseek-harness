import { describe, expect, it, vi } from 'vitest'
import type { ElectronHttpExecutor } from 'electron-updater/out/electronHttpExecutor.js'
import {
  createGiteeUpdateInfo, decodeGiteeSplitUrl, encodeGiteeSplitUrl, GiteeReleaseProvider, GITEE_SPLIT_SCHEME,
  groupGiteeReleaseAssets, parseGiteeReleaseVersion, selectGiteeRelease,
} from '../src/updates/gitee/provider.ts'

function release(tag: string, assets: Array<{ name: string; url?: string }>, body = '说明') {
  return {
    tag_name: tag,
    name: `Release ${tag}`,
    body,
    prerelease: false,
    created_at: '2026-12-19T00:00:00Z',
    assets: assets.map(asset => ({
      name: asset.name,
      browser_download_url: asset.url ?? `https://gitee.com/org/app/releases/download/${tag}/${asset.name}`,
    })),
  }
}

function providerWith(releases: unknown, platform: 'darwin' | 'win32' | 'linux' = 'darwin', arch = 'arm64', raw = false) {
  const requests: string[] = []
  const executor = {
    request: vi.fn(async (options: { readonly path?: string; readonly url?: URL }) => {
      requests.push(String(options.url ?? options.path))
      return raw ? String(releases) : JSON.stringify(releases)
    }),
  } as object as ElectronHttpExecutor
  const provider = new GiteeReleaseProvider(
    { owner: 'org', repo: 'app', channel: 'stable' },
    { isUseMultipleRangeRequest: false, platform, executor },
    platform,
    arch,
  )
  return { provider, requests }
}

describe('Gitee release update provider', () => {
  it('parses tags with and without a v prefix', () => {
    expect(parseGiteeReleaseVersion('v0.3.0-rc.5')).toBe('0.3.0-rc.5')
    expect(parseGiteeReleaseVersion('desktop-v1.2.3')).toBe('1.2.3')
    expect(parseGiteeReleaseVersion('nightly')).toBeUndefined()
  })

  it('selects the highest release with an installer matching platform and architecture', () => {
    const selected = selectGiteeRelease([
      { tag: 'v0.3.0-rc.4', prerelease: false, createdAt: '2026-01-01T00:00:00Z', assets: [{ name: 'app-mac-arm64.zip', url: 'https://gitee.com/org/app/old.zip' }] },
      {
        tag: 'v0.3.0-rc.5', prerelease: false, createdAt: '2026-01-02T00:00:00Z',
        assets: [
          { name: 'app-mac-x64.zip', url: 'https://gitee.com/org/app/x64.zip' },
          { name: 'app-mac-arm64.zip', url: 'https://gitee.com/org/app/arm64.zip' },
        ],
      },
      { tag: 'v0.4.0', prerelease: false, createdAt: '2026-01-03T00:00:00Z', assets: [{ name: 'notes.txt', url: 'https://gitee.com/org/app/notes.txt' }] },
    ], { platform: 'darwin', arch: 'arm64' })
    expect(selected?.version).toBe('0.3.0-rc.5')
    expect(selected?.asset.name).toBe('app-mac-arm64.zip')
  })

  it('reads Gitee releases, exposes release notes, and resolves download URLs without checksums', async () => {
    const { provider, requests } = providerWith([
      release('nightly', [{ name: 'app-mac-arm64.zip' }]),
      release('v0.3.0-rc.4', [{ name: 'app-mac-arm64.zip' }]),
      release('v0.3.0-rc.5', [
        { name: 'app-mac-x64.zip' },
        { name: 'app-mac-arm64.zip' },
      ], '## 0.3.0-rc.5\n- 新增检查更新按钮\n- 支持 Gitee 发行版'),
    ])
    provider.setRequestHeaders({ accept: 'application/json' })
    const info = await provider.getLatestVersion()
    expect(info).toMatchObject({
      version: '0.3.0-rc.5',
      releaseName: 'Release v0.3.0-rc.5',
      releaseNotes: '## 0.3.0-rc.5\n- 新增检查更新按钮\n- 支持 Gitee 发行版',
      releaseDate: '2026-12-19T00:00:00Z',
    })
    expect(requests[0]).toContain('/api/v5/repos/org/app/releases')
    expect(requests[0]).toContain('per_page=100')
    const files = provider.resolveFiles(info)
    expect(files).toHaveLength(1)
    expect(files[0]?.url.href).toBe('https://gitee.com/org/app/releases/download/v0.3.0-rc.5/app-mac-arm64.zip')
    expect(files[0]?.info.sha512).toBeUndefined()
  })

  it('selects Windows and Linux installers by platform extension', () => {
    const assets = [
      { name: 'app-win-x64.exe', url: 'https://gitee.com/org/app/setup.exe' },
      { name: 'app-linux-x64.AppImage', url: 'https://gitee.com/org/app/app.AppImage' },
      { name: 'app-mac-arm64.zip', url: 'https://gitee.com/org/app/mac.zip' },
    ]
    expect(selectGiteeRelease([{ tag: 'v1.0.0', prerelease: false, createdAt: '', assets }], { platform: 'win32', arch: 'x64' })?.asset.name)
      .toBe('app-win-x64.exe')
    expect(selectGiteeRelease([{ tag: 'v1.0.0', prerelease: false, createdAt: '', assets }], { platform: 'linux', arch: 'x64' })?.asset.name)
      .toBe('app-linux-x64.AppImage')
  })

  it('reads GitCode public releases through the GitCode API', async () => {
    const requests: Array<{ readonly hostname?: string; readonly path?: string }> = []
    const executor = {
      request: vi.fn(async (options: { readonly hostname?: string; readonly path?: string }) => {
        requests.push(options)
        return JSON.stringify([release('v0.4.0-rc.2', [
          { name: 'yuanshu-workbench-mac-arm64.zip', url: 'https://gitcode.com/Jason0907/yuanshu-workbench-updates-mac/releases/download/v0.4.0-rc.2/yuanshu-workbench-mac-arm64.zip' },
        ])])
      }),
    } as object as ElectronHttpExecutor
    const provider = new GiteeReleaseProvider({
      kind: 'gitcode', owner: 'Jason0907', repo: 'yuanshu-workbench-updates-mac',
      apiOrigin: 'https://api.gitcode.com', channel: 'stable',
    }, { isUseMultipleRangeRequest: false, platform: 'darwin', executor }, 'darwin', 'arm64')
    const info = await provider.getLatestVersion()
    expect(info.version).toBe('0.4.0-rc.2')
    expect(requests[0]?.hostname).toBe('api.gitcode.com')
    expect(requests[0]?.path).toContain('/api/v5/repos/Jason0907/yuanshu-workbench-updates-mac/releases')
    expect(provider.resolveFiles(info)[0]?.url.href).toContain('/releases/download/v0.4.0-rc.2/yuanshu-workbench-mac-arm64.zip')
  })

  it('falls back to the GitCode web release API when the v5 API is rate limited', async () => {
    const requests: Array<{ readonly hostname?: string; readonly path?: string }> = []
    const executor = {
      request: vi.fn(async (options: { readonly hostname?: string; readonly path?: string }) => {
        requests.push(options)
        if (requests.length === 1) throw new Error('429 Too Many Requests')
        return JSON.stringify({
          page_num: 1,
          page_size: 100,
          total: 1,
          page_count: 1,
          content: [{
            tag_name: 'v0.4.1-alpha.1',
            name: '元枢工作台 Windows v0.4.1-alpha.1',
            description: '元枢工作台 Windows 桌面端更新包 0.4.1-alpha.1',
            created_at: '2026-12-31T10:49:35.830+08:00',
            release_status: 0,
            assets: {
              count: 1,
              sources: [{ format: 'zip', url: 'https://raw.gitcode.com/Jason0907/yuanshu-workbench-updates-win/archive/refs/heads/v0.4.1-alpha.1.zip' }],
              links: [{
                name: 'deepseek-harness-0.4.1-alpha.1-win-x64.exe',
                url: 'https://gitcode.com/Jason0907/yuanshu-workbench-updates-win/releases/download/v0.4.1-alpha.1/deepseek-harness-0.4.1-alpha.1-win-x64.exe',
              }],
            },
          }],
        })
      }),
    } as object as ElectronHttpExecutor
    const provider = new GiteeReleaseProvider({
      kind: 'gitcode', owner: 'Jason0907', repo: 'yuanshu-workbench-updates-win',
      apiOrigin: 'https://api.gitcode.com', channel: 'stable',
    }, { isUseMultipleRangeRequest: false, platform: 'win32', executor }, 'win32', 'x64')
    const info = await provider.getLatestVersion()
    expect(info).toMatchObject({
      version: '0.4.1-alpha.1',
      releaseName: '元枢工作台 Windows v0.4.1-alpha.1',
      releaseNotes: '元枢工作台 Windows 桌面端更新包 0.4.1-alpha.1',
    })
    expect(provider.resolveFiles(info)[0]?.url.href)
      .toBe('https://gitcode.com/Jason0907/yuanshu-workbench-updates-win/releases/download/v0.4.1-alpha.1/deepseek-harness-0.4.1-alpha.1-win-x64.exe')
    expect(requests).toHaveLength(2)
    expect(requests[0]?.hostname).toBe('api.gitcode.com')
    expect(requests[1]?.hostname).toBe('web-api.gitcode.com')
    expect(requests[1]?.path).toContain('/api/v2/projects/Jason0907%2Fyuanshu-workbench-updates-win/releases')
  })

  it('rejects invalid release responses and repositories without a compatible installer', async () => {
    const invalid = providerWith({ not: 'an array' })
    await expect(invalid.provider.getLatestVersion()).rejects.toThrow(/must be an array/u)

    const broken = providerWith('not json', 'darwin', 'arm64', true)
    await expect(broken.provider.getLatestVersion()).rejects.toThrow(/not valid JSON/u)

    const empty = providerWith([])
    await expect(empty.provider.getLatestVersion()).rejects.toThrow(/no compatible release installer/u)

    const wrongArch = providerWith([release('v1.0.0', [{ name: 'app-mac-x64.zip' }])], 'darwin', 'arm64')
    await expect(wrongArch.provider.getLatestVersion()).rejects.toThrow(/no compatible release installer/u)
  })

  it('combines split parts into one logical installer in part order', async () => {
    const { provider } = providerWith([
      release('v0.3.0-rc.6', [
        { name: 'app-win-arm64.exe.003' },
        { name: 'app-win-arm64.exe.001' },
        { name: 'app-win-arm64.exe.002' },
      ], '## 0.3.0-rc.6\n修复大文件上传'),
    ], 'win32', 'arm64')
    const info = await provider.getLatestVersion()
    expect(info.version).toBe('0.3.0-rc.6')
    const files = provider.resolveFiles(info)
    expect(files[0]?.url.protocol).toBe(GITEE_SPLIT_SCHEME)
    expect(files[0]?.url.pathname).toBe('/app-win-arm64.exe')
    const split = decodeGiteeSplitUrl(files[0]!.url)
    expect(split?.name).toBe('app-win-arm64.exe')
    expect(split?.parts).toEqual([
      'https://gitee.com/org/app/releases/download/v0.3.0-rc.6/app-win-arm64.exe.001',
      'https://gitee.com/org/app/releases/download/v0.3.0-rc.6/app-win-arm64.exe.002',
      'https://gitee.com/org/app/releases/download/v0.3.0-rc.6/app-win-arm64.exe.003',
    ])
  })

  it('supports .partN split names and drops incomplete split groups', () => {
    const logical = groupGiteeReleaseAssets([
      { name: 'app-mac-arm64.zip.part2', url: 'https://gitee.com/org/app/p2.zip' },
      { name: 'app-mac-arm64.zip.part1', url: 'https://gitee.com/org/app/p1.zip' },
      { name: 'broken-mac-arm64.zip.001', url: 'https://gitee.com/org/app/b1.zip' },
      { name: 'broken-mac-arm64.zip.003', url: 'https://gitee.com/org/app/b3.zip' },
    ])
    expect(logical.map(asset => asset.name)).toEqual(['app-mac-arm64.zip'])
    expect(decodeGiteeSplitUrl(new URL(logical[0]!.url))?.parts).toEqual([
      'https://gitee.com/org/app/p1.zip', 'https://gitee.com/org/app/p2.zip',
    ])
    const encoded = new URL(encodeGiteeSplitUrl('app-mac-arm64.zip', ['https://gitee.com/org/app/p1.zip']))
    expect(decodeGiteeSplitUrl(encoded)).toEqual({
      name: 'app-mac-arm64.zip', parts: ['https://gitee.com/org/app/p1.zip'],
    })
    expect(decodeGiteeSplitUrl(new URL('dsh-gitee-split://gitee.invalid/app.zip?parts=not-base64'))).toBeUndefined()
    expect(decodeGiteeSplitUrl(new URL('https://gitee.com/org/app.zip'))).toBeUndefined()
  })

  it('creates update info without release notes when the description is empty', () => {
    const info = createGiteeUpdateInfo({
      release: { tag: 'v1.0.0', name: 'v1.0.0', body: '   ', prerelease: false, createdAt: '2026-01-01T00:00:00Z',
        assets: [{ name: 'app-mac-arm64.zip', url: 'https://gitee.com/org/app/app.zip' }] },
      version: '1.0.0',
      asset: { name: 'app-mac-arm64.zip', url: 'https://gitee.com/org/app/app.zip' },
    })
    expect(info.releaseNotes).toBeUndefined()
    expect(info.releaseName).toBe('v1.0.0')
  })
})
