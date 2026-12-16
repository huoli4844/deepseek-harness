/** 本地 OEM 品牌的构建回归；使用临时目录，不访问网络、不重写仓库资源。 */
import { mkdtemp, mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import sharp from 'sharp'
import { FALLBACK_NAME, loadDesktopBrandCache, normalizeDesktopBrandName, readPackagedDesktopBrandName } from '../src/desktop-brand-cache.ts'
import { renderDesktopBrand } from '../scripts/render-yuanshu-brand.ts'
import { createElectronBuilderConfig } from '../scripts/electron-builder-config.mjs'

async function fixture() {
  const home = await mkdtemp(join(tmpdir(), 'desktop-brand-'))
  onTestFinished(() => rm(home, { recursive: true, force: true }))
  const cache = join(home, 'cache/yuanshu-platform-core/desktop-brand')
  await mkdir(cache, { recursive: true })
  for (const path of ['resources', 'installer/assets', 'renderer/assets']) await mkdir(join(home, path), { recursive: true })
  await copyFile(new URL('../resources/yuanshu-logo.svg', import.meta.url), join(home, 'resources/yuanshu-logo.svg'))
  return { home, cache }
}

it('缺少缓存使用默认品牌，独立缓存名称无需等待 Logo', async () => {
  const { home, cache } = await fixture()
  expect(await loadDesktopBrandCache(home)).toMatchObject({ name: FALLBACK_NAME, cached: false })
  await writeFile(join(cache, 'system-name.txt'), '测试企业\n')
  expect(await loadDesktopBrandCache(home)).toMatchObject({ name: '测试企业', cached: false })
})

it.each(['', '../其他目录', '名称\n下一行', '名称:非法', 'a'.repeat(101)])('拒绝不适合安装包名称的值：%s', (value) => {
  expect(normalizeDesktopBrandName(value)).toBeUndefined()
})

it('真实生成器把缓存名称和图片写入安装资源', async () => {
  const { home, cache } = await fixture()
  const png = await sharp({ create: { width: 16, height: 16, channels: 4, background: '#f00' } }).png().toBuffer()
  await writeFile(join(cache, 'system-name.txt'), '测试 & 企业')
  await writeFile(join(cache, 'icon.bin'), png)
  await writeFile(join(cache, 'icon-mime.txt'), 'image/png')
  expect(await renderDesktopBrand(home, home)).toEqual({ name: '测试 & 企业', productName: '测试 & 企业', cached: true })
  expect(await readFile(join(home, 'renderer/assets/welcome-brand.svg'), 'utf8')).toContain('测试 &amp; 企业')
  expect((await sharp(join(home, 'resources/icon-windows.png')).metadata()).width).toBe(1024)
  expect((await readFile(join(home, 'resources/tray-windows.ico'))).readUInt16LE(2)).toBe(1)
})

it.each(['损坏的图片', '<svg xmlns="http://www.w3.org/2000/svg"><image href="file:///etc/hosts"/></svg>'])('无效图片回退默认 Logo 并保留名称', async (content) => {
  const { home, cache } = await fixture()
  await writeFile(join(cache, 'system-name.txt'), '测试企业')
  await writeFile(join(cache, 'icon.bin'), content)
  await writeFile(join(cache, 'icon-mime.txt'), 'image/svg+xml')
  expect(await renderDesktopBrand(home, home)).toMatchObject({ productName: '测试企业', cached: false })
})

it('新电脑不依赖本地缓存即可读取随包名称，保留原 package name', async () => {
  const { home } = await fixture()
  await writeFile(join(home, 'package.json'), JSON.stringify({ name: '@deepseek-ai/dsh-desktop', dshDesktopProductName: '测试企业' }))
  expect(readPackagedDesktopBrandName(home)).toBe('测试企业')
  const metadata: unknown = JSON.parse(await readFile(join(home, 'package.json'), 'utf8'))
  expect(metadata).toMatchObject({ name: '@deepseek-ai/dsh-desktop' })
})

it('构建器使用传入的品牌名称并保持发行身份', () => {
  const env = { DSH_DESKTOP_APP_ID: 'com.example.brand', DSH_DESKTOP_UNSIGNED: '1',
    DSH_DESKTOP_MANDATORY_UPDATE_TEST_ORIGIN: 'https://policy.example.com',
    DSH_DESKTOP_MANDATORY_UPDATE_CONFIG: JSON.stringify({ allowedAuthOrigins: ['https://login.example.com'] }),
  }
  const config = createElectronBuilderConfig({ ...env, DSH_DESKTOP_PRODUCT_NAME: '测试企业' }, 'win32', 'x64')
  expect(config.productName).toBe('测试企业')
  expect(config.extraMetadata.dshDesktopProductName).toBe('测试企业')
  expect(config.extraMetadata.name).toBe('@yuanshu/dsh-desktop')
  expect(config.extraMetadata.productName).toBeUndefined()
  expect(config.appId).toBe('com.example.brand')
  expect(config.protocols[0]?.schemes).toEqual(['yuanshu'])
  expect(config.win.executableName).toBe('yuanshu')
  expect(createElectronBuilderConfig(env, 'win32', 'x64').productName).toBe(FALLBACK_NAME)
})
