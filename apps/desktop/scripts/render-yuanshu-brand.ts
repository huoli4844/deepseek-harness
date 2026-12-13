/** 使用上一轮成功缓存的 OEM 名称与 Logo 生成桌面图标，失败时回退仓库快照。 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'
import sharp from 'sharp'
import { packIco, renderTrayIconEntries } from './render-tray-icon.ts'
import { desktopBrandLogoDataUri, loadDesktopBrandCache } from '../src/desktop-brand-cache.ts'

const root = fileURLToPath(new URL('../', import.meta.url))

/** 从 PNG/SVG/JPEG 缓存生成可嵌入资源；sharp 读取图像内容并统一栅格化。 */
async function embeddedMark(logo: Buffer): Promise<string> {
  const svg = logo.toString('utf8')
  if (/<(?:script|foreignObject)\b|<!DOCTYPE|<!ENTITY|\bon\w+\s*=|(?:href|url)\s*[=(]/iu.test(svg)) {
    throw new Error('desktop brand: SVG 不允许外部资源或可执行内容')
  }
  const metadata = await sharp(logo, { limitInputPixels: 40_000_000 }).metadata()
  if (!metadata.width || !metadata.height || metadata.width > 8192 || metadata.height > 8192) {
    throw new Error('desktop brand: OEM Logo 尺寸无效')
  }
  const png = await sharp(logo, { limitInputPixels: 40_000_000 }).resize(680, 680, { fit: 'contain' }).png().toBuffer()
  return `<image href="${desktopBrandLogoDataUri(png)}" x="172" y="172" width="680" height="680" preserveAspectRatio="xMidYMid meet"/>`
}

/** 写入图标、欢迎页和 NSIS 展示资源；系统名称仅嵌入展示资源，不影响应用身份目录。 */
export async function renderDesktopBrand(
  rootDirectory = root, home = resolveDshHome(),
): Promise<{ readonly name: string; readonly productName: string; readonly cached: boolean }> {
  const brand = await loadDesktopBrandCache(home)
  const { name } = brand
  let cached = brand.cached
  let mark: string
  try { mark = await embeddedMark(brand.logo) }
  catch {
    cached = false
    mark = await embeddedMark(await readFile(`${rootDirectory}/resources/yuanshu-logo.svg`))
  }
  const tile = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024"><rect x="32" y="32" width="960" height="960" rx="210" fill="#fff"/><g id="tray-glyph">${mark}</g></svg>`
  for (const variant of ['icon', 'icon-macos', 'icon-windows']) {
    await writeFile(`${rootDirectory}/resources/${variant}.svg`, tile)
    await sharp(Buffer.from(tile)).png().toFile(`${rootDirectory}/resources/${variant}.png`)
  }
  const entries = await renderTrayIconEntries(Buffer.from(tile))
  await writeFile(`${rootDirectory}/resources/tray-windows.ico`, packIco(entries))
  const tagline = 'AI 智慧领域大脑'
  const productName = name
  const banner = (dark: boolean) => `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="196"><rect width="600" height="196" fill="${dark ? '#202124' : '#ffffff'}"/>${mark.replace('x="172" y="172" width="680" height="680"','x="34" y="48" width="100" height="100"')}<g fill="${dark ? '#ffffff' : '#172334'}" font-family="PingFang SC,Microsoft YaHei,sans-serif"><text x="160" y="92" font-size="38" font-weight="600">${escapeXml(name)}</text><text x="160" y="133" font-size="25">${escapeXml(tagline)}</text></g></svg>`
  for (const dark of [false, true]) for (const scale of [1, 2]) {
    await sharp(Buffer.from(banner(dark))).resize(600 * scale, 196 * scale).png()
      .toFile(`${rootDirectory}/installer/assets/brand${dark ? '-dark' : ''}${scale === 2 ? '-2x' : ''}.png`)
  }
  const sidebar = `<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314"><rect width="164" height="314" fill="#f4f7fb"/>${mark.replace('x="172" y="172" width="680" height="680"','x="32" y="72" width="100" height="100"')}</svg>`
  await sharp(Buffer.from(sidebar)).png().toFile(`${rootDirectory}/installer/assets/uninstaller-sidebar.png`)
  const welcome = `<svg xmlns="http://www.w3.org/2000/svg" width="472" height="40">${mark.replace('x="172" y="172" width="680" height="680"','x="0" y="0" width="40" height="40"')}<text x="54" y="28" fill="#172334" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="23">${escapeXml(name)}</text></svg>`
  await writeFile(`${rootDirectory}/renderer/assets/welcome-brand.svg`, welcome)
  return { name, productName, cached }
}

function escapeXml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const result = await renderDesktopBrand()
  process.stdout.write(`桌面品牌资源已生成：${result.cached ? '本地 OEM 快照' : '随包默认标识'}\n`)
}
