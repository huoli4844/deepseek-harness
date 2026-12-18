/** 元枢安装版默认业务包、旧配置补齐和登录策略回归，不启动 Electron 或访问网络。 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it, onTestFinished } from 'vitest'
import { composeEntries, loadProfileDirectory } from '@deepseek-ai/dsh-app-boot'
import { createPluginProfile } from '../src/project-manager.ts'
import { YUANSHU_DESKTOP_BUNDLES, YUANSHU_DESKTOP_EXTRA_BUNDLES, usesYuanshuDesktopLogin } from '../src/yuanshu-product.ts'
import { assertYuanshuPackageAssets } from '../scripts/yuanshu-package-assets.ts'
import { selectDesktopPackageClosure, tenantBundleNames, type PackedDesktopPackage } from '../scripts/prepare-package-set.ts'
import { ensureDevelopmentProfilePlugin } from '../scripts/development-profile-plugin.ts'

it('安装版默认元枢登录，开发模式保留显式开关', () => {
  expect(usesYuanshuDesktopLogin(true, {})).toBe(true)
  expect(usesYuanshuDesktopLogin(true, { DSH_DESKTOP_WEB_LOGIN: '0' })).toBe(false)
  expect(usesYuanshuDesktopLogin(false, { DSH_DESKTOP_WEB_LOGIN: '1' })).toBe(true)
  expect(usesYuanshuDesktopLogin(false, {})).toBe(false)
})

it('首次安装加载元枢业务包，旧配置补齐且不覆盖其他设置', () => {
  const root = mkdtempSync(join(tmpdir(), 'yuanshu-desktop-'))
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  createPluginProfile(root)
  const path = join(root, 'package.json')
  const manifest = JSON.parse(readFileSync(path, 'utf8')) as {
    dsh: { profile: { bundles: string[] } }
    dependencies: Record<string, string>
  }
  expect(manifest.dsh.profile.bundles).toEqual(expect.arrayContaining([...YUANSHU_DESKTOP_BUNDLES]))
  const tenantBundles = [
    '@deepseek-ai/dsh-yuanshu-hangyu',
    '@deepseek-ai/dsh-yuanshu-hangyu-tasks',
    '@deepseek-ai/dsh-yuanshu-session-panel',
    '@deepseek-ai/dsh-yuanshu-my-tasks',
    '@deepseek-ai/dsh-yuanshu-work-records',
    '@deepseek-ai/dsh-yuanshu-engineering-calendar',
    '@deepseek-ai/dsh-yuanshu-procurement-center',
    '@deepseek-ai/dsh-yuanshu-project-management',
    '@deepseek-ai/dsh-yuanshu-material-center',
    '@deepseek-ai/dsh-yuanshu-quality-center',
    '@deepseek-ai/dsh-yuanshu-finance-center',
    '@deepseek-ai/dsh-yuanshu-human-center',
  ]
  for (const name of tenantBundles) {
    expect(manifest.dsh.profile.bundles).not.toContain(name)
    expect(manifest.dependencies).not.toHaveProperty(name)
  }
  manifest.dsh.profile.bundles = ['@deepseek-ai/dsh-web-app', 'custom-bundle']
  manifest.dependencies.custom = '1.0.0'
  writeFileSync(path, JSON.stringify(manifest))
  createPluginProfile(root)
  const migrated: unknown = JSON.parse(readFileSync(path, 'utf8'))
  expect(migrated).toMatchObject({ dependencies: { custom: '1.0.0' }, dsh: { profile: {
    bundles: ['@deepseek-ai/dsh-web-app', '@deepseek-ai/dsh-desktop-host', 'custom-bundle',
      ...YUANSHU_DESKTOP_BUNDLES, ...YUANSHU_DESKTOP_EXTRA_BUNDLES],
  } } })
  const before = readFileSync(path, 'utf8')
  createPluginProfile(root)
  expect(readFileSync(path, 'utf8')).toBe(before)
})

it('真实 Loader 组合包含工作台、资料库、技能市场及元枢登录服务', () => {
  const root = mkdtempSync(join(tmpdir(), 'yuanshu-composition-'))
  onTestFinished(() => { rmSync(root, { recursive: true, force: true }) })
  createPluginProfile(root)
  // 开发环境按启动器补齐工作区插件链接，安装包则由包闭包提供依赖。
  for (const name of ['@deepseek-ai/dsh-desktop-host', ...YUANSHU_DESKTOP_BUNDLES]) {
    const directory = name === '@deepseek-ai/dsh-desktop-host' ? 'apps/desktop-host' : `packages/experimental/${name.replace('@deepseek-ai/dsh-', '')}`
    ensureDevelopmentProfilePlugin(root, name, fileURLToPath(new URL(`../../../${directory}`, import.meta.url)))
  }
  const profile = loadProfileDirectory('dsh', root, fileURLToPath(new URL('../../cli/package.json', import.meta.url)))
  expect(profile.skippedBundles).toEqual([])
  const entries = composeEntries([...profile.layers.map(layer => layer.patches), profile.patches])
  for (const name of [...YUANSHU_DESKTOP_BUNDLES, '@deepseek-ai/dsh-yuanshu-login-server']) {
    expect(entries.some(entry => entry.name === name && entry.disabled !== true)).toBe(true)
  }
})

it('安装包闭包必须包含元枢业务包，缺少任一包即失败', () => {
  const names = ['@deepseek-ai/dsh', '@deepseek-ai/dsh-desktop-host', ...YUANSHU_DESKTOP_BUNDLES]
  const available = new Map<string, PackedDesktopPackage>(names.map(name => [name, {
    tarball: `${name}.tgz`, manifest: { name, version: '1.0.0' },
  }]))
  const selected = selectDesktopPackageClosure(available, { platform: 'darwin', arch: 'arm64' }, YUANSHU_DESKTOP_BUNDLES)
  expect(selected).toHaveLength(names.length)
  available.delete('@deepseek-ai/dsh-yuanshu-platform-core')
  expect(() => selectDesktopPackageClosure(available, { platform: 'darwin', arch: 'arm64' }, YUANSHU_DESKTOP_BUNDLES))
    .toThrow('omit @deepseek-ai/dsh-yuanshu-platform-core')
})

it('缺少技能正文时阻止工作台进入安装包', () => {
  expect(() => { assertYuanshuPackageAssets('@deepseek-ai/dsh-yuanshu-platform-core', [
    'package/lib/index.js', 'package/lib/client.js', 'package/dsh/cordis.patch.yml',
  ], fileURLToPath(new URL('../../..', import.meta.url))) }).toThrow('skills/yuanshu-')
})

it('缺少航宇原型数据注入脚本时阻止插件进入安装包', () => {
  expect(() => { assertYuanshuPackageAssets('@deepseek-ai/dsh-yuanshu-hangyu', [
    'package/lib/index.js', 'package/lib/client.js', 'package/dsh/cordis.patch.yml',
    'package/demo/brain/index.html', 'package/demo/cost/index.html', 'package/demo/manufacturing/index.html',
  ], fileURLToPath(new URL('../../..', import.meta.url))) }).toThrow('demo/cost/live-data.js')
})

it('租户目录中的业务插件会加入桌面随包闭包', () => {
  expect(tenantBundleNames(fileURLToPath(new URL('../../..', import.meta.url)))).toEqual(expect.arrayContaining([
    '@deepseek-ai/dsh-yuanshu-hangyu',
    '@deepseek-ai/dsh-yuanshu-hangyu-tasks',
    '@deepseek-ai/dsh-yuanshu-session-panel',
    '@deepseek-ai/dsh-yuanshu-conversation-home',
  ]))
})

it('纯宿主业务包不要求客户端入口，客户端业务包仍要求', () => {
  const root = fileURLToPath(new URL('../../..', import.meta.url))
  expect(() => {
    assertYuanshuPackageAssets('@deepseek-ai/dsh-yuanshu-tenant-runtime', [
      'package/lib/index.js', 'package/dsh/cordis.patch.yml', 'package/package.json',
    ], root, { name: '@deepseek-ai/dsh-yuanshu-tenant-runtime' })
  }).not.toThrow()
  expect(() => {
    assertYuanshuPackageAssets('@deepseek-ai/dsh-yuanshu-feedback', [
      'package/lib/index.js', 'package/dsh/cordis.patch.yml', 'package/package.json',
    ], root, { name: '@deepseek-ai/dsh-yuanshu-feedback', dsh: { client: {} } })
  }).toThrow('lib/client.js')
})
