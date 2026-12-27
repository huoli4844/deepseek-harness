import { describe, expect, it } from 'vitest'
import { parseGitCodeRepository, parseGitHubRepository, resolveYuanshuUpdateFeed } from '../src/yuanshu-update-feed.ts'

describe('yuanshu update feed', () => {
  it('returns undefined until a feed URL is configured', () => {
    expect(resolveYuanshuUpdateFeed({ url: '', channel: 'stable' }, 'darwin', 'arm64')).toBeUndefined()
    expect(resolveYuanshuUpdateFeed({ url: '   ', channel: 'stable' }, 'darwin', 'arm64')).toBeUndefined()
  })

  it('appends the target directory to one shared update root', () => {
    expect(resolveYuanshuUpdateFeed({ url: 'https://updates.example.com/yuanshu/feeds', channel: 'stable' }, 'darwin', 'arm64'))
      .toEqual({ url: 'https://updates.example.com/yuanshu/feeds/mac-arm64/', channel: 'stable', updaterCacheDirName: 'yuanshu-desktop-updater' })
    expect(resolveYuanshuUpdateFeed({ url: 'https://updates.example.com/yuanshu/feeds/', channel: 'develop' }, 'win32', 'x64'))
      .toEqual({ url: 'https://updates.example.com/yuanshu/feeds/win-x64/', channel: 'develop', updaterCacheDirName: 'yuanshu-desktop-updater' })
  })

  it('keeps an address that already names the current target directory', () => {
    expect(resolveYuanshuUpdateFeed({ url: 'https://updates.example.com/feeds/linux-x64', channel: 'nightly' }, 'linux', 'x64'))
      .toEqual({ url: 'https://updates.example.com/feeds/linux-x64/', channel: 'nightly', updaterCacheDirName: 'yuanshu-desktop-updater' })
  })

  it('rejects unsupported platforms and architectures', () => {
    expect(() => resolveYuanshuUpdateFeed({ url: 'https://updates.example.com/feeds', channel: 'stable' }, 'freebsd', 'x64'))
      .toThrow(/unsupported feed platform/u)
    expect(() => resolveYuanshuUpdateFeed({ url: 'https://updates.example.com/feeds', channel: 'stable' }, 'darwin', 'ia32'))
      .toThrow(/unsupported feed architecture/u)
  })

  it('recognizes Gitee public repository URLs as release sources', () => {
    const expected = {
      kind: 'gitee', owner: 'yuanshu', repo: 'desktop-release', channel: 'stable', updaterCacheDirName: 'yuanshu-desktop-updater',
    }
    expect(resolveYuanshuUpdateFeed({ url: 'https://gitee.com/yuanshu/desktop-release', channel: 'stable' }, 'darwin', 'arm64'))
      .toEqual(expected)
    expect(resolveYuanshuUpdateFeed({ url: 'https://gitee.com/yuanshu/desktop-release/', channel: 'stable' }, 'win32', 'x64'))
      .toEqual(expected)
    expect(resolveYuanshuUpdateFeed({ url: 'https://gitee.com/yuanshu/desktop-release.git', channel: 'stable' }, 'linux', 'x64'))
      .toEqual(expected)
    expect(resolveYuanshuUpdateFeed({ url: 'https://gitee.com/yuanshu/desktop-release/releases', channel: 'stable' }, 'darwin', 'arm64'))
      .toEqual(expected)
  })

  it('recognizes GitCode public repository URLs as release sources', () => {
    const expected = {
      kind: 'gitcode', owner: 'Jason0907', repo: 'yuanshu-workbench-updates-mac',
      apiOrigin: 'https://api.gitcode.com', channel: 'stable', updaterCacheDirName: 'yuanshu-desktop-updater',
    }
    expect(parseGitCodeRepository('https://gitcode.com/Jason0907/yuanshu-workbench-updates-mac/')).toEqual({
      owner: 'Jason0907', repo: 'yuanshu-workbench-updates-mac',
    })
    expect(resolveYuanshuUpdateFeed({
      url: '', urls: { mac: 'https://gitcode.com/Jason0907/yuanshu-workbench-updates-mac' }, channel: 'stable',
    }, 'darwin', 'arm64')).toEqual(expected)
    expect(resolveYuanshuUpdateFeed({
      url: 'https://gitcode.com/Jason0907/yuanshu-workbench-updates-win', channel: 'stable',
    }, 'win32', 'x64')).toEqual({
      kind: 'gitcode', owner: 'Jason0907', repo: 'yuanshu-workbench-updates-win',
      apiOrigin: 'https://api.gitcode.com', channel: 'stable', updaterCacheDirName: 'yuanshu-desktop-updater',
    })
    expect(resolveYuanshuUpdateFeed({
      url: '', urls: {
        mac: 'https://gitcode.com/Jason0907/yuanshu-workbench-updates-mac',
        win: 'https://gitcode.com/Jason0907/yuanshu-workbench-updates-win',
      }, channel: 'stable',
    }, 'win32', 'x64')).toMatchObject({ kind: 'gitcode', repo: 'yuanshu-workbench-updates-win' })
  })

  it('recognizes GitHub public repository URLs as release sources', () => {
    expect(parseGitHubRepository('https://github.com/jasonhe0907/yuanshu-workbench-updates-mac'))
      .toEqual({ owner: 'jasonhe0907', repo: 'yuanshu-workbench-updates-mac' })
    const expected = {
      kind: 'github', owner: 'jasonhe0907', repo: 'yuanshu-workbench-updates-win',
      channel: 'stable', updaterCacheDirName: 'yuanshu-desktop-updater',
    }
    expect(resolveYuanshuUpdateFeed({
      url: '', urls: { mac: 'https://github.com/jasonhe0907/yuanshu-workbench-updates-mac', win: 'https://github.com/jasonhe0907/yuanshu-workbench-updates-win' },
      channel: 'stable',
    }, 'darwin', 'arm64')).toEqual({
      kind: 'github', owner: 'jasonhe0907', repo: 'yuanshu-workbench-updates-mac',
      channel: 'stable', updaterCacheDirName: 'yuanshu-desktop-updater',
    })
    expect(resolveYuanshuUpdateFeed({ url: 'https://github.com/jasonhe0907/yuanshu-workbench-updates-win/releases', channel: 'stable' }, 'win32', 'x64'))
      .toEqual(expected)
    expect(resolveYuanshuUpdateFeed({ url: 'https://www.github.com/org/app.git', channel: 'stable' }, 'linux', 'x64'))
      .toMatchObject({ kind: 'github', owner: 'org', repo: 'app' })
  })

  it('uses per-platform update repositories and falls back to the shared URL', () => {
    const config = {
      url: 'https://gitee.com/yuanshu/desktop-shared',
      urls: { mac: 'https://gitee.com/yuanshu/desktop-mac', win: 'https://gitee.com/yuanshu/desktop-win', linux: '' },
      channel: 'stable' as const,
    }
    expect(resolveYuanshuUpdateFeed(config, 'darwin', 'arm64')).toEqual({
      kind: 'gitee', owner: 'yuanshu', repo: 'desktop-mac', channel: 'stable', updaterCacheDirName: 'yuanshu-desktop-updater',
    })
    expect(resolveYuanshuUpdateFeed(config, 'win32', 'x64')).toEqual({
      kind: 'gitee', owner: 'yuanshu', repo: 'desktop-win', channel: 'stable', updaterCacheDirName: 'yuanshu-desktop-updater',
    })
    expect(resolveYuanshuUpdateFeed(config, 'linux', 'x64')).toEqual({
      kind: 'gitee', owner: 'yuanshu', repo: 'desktop-shared', channel: 'stable', updaterCacheDirName: 'yuanshu-desktop-updater',
    })
    expect(resolveYuanshuUpdateFeed({
      url: '', urls: { win: 'https://updates.example.com/yuanshu/feeds' }, channel: 'develop',
    }, 'win32', 'x64')).toEqual({
      url: 'https://updates.example.com/yuanshu/feeds/win-x64/', channel: 'develop', updaterCacheDirName: 'yuanshu-desktop-updater',
    })
  })
})
