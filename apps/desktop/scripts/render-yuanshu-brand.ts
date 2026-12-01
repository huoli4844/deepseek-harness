/** 将项目现有元枢矢量标识生成桌面发行资源，不联网、不改应用标识及用户数据目录。 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { packIco, renderTrayIconEntries } from './render-tray-icon.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const name = '元枢'
const tagline = 'AI 智慧领域大脑'

/** 本地 SVG 为云端 OEM 已发布的元枢 Logo 快照，生成过程不依赖网络。 */
async function main(): Promise<void> {
  const logo = await readFile(`${root}resources/yuanshu-logo.svg`, 'utf8')
  const inner = logo.replace(/<svg[^>]*>/u, '').replace('</svg>', '')
  const mark = (x: number, y: number, edge: number) =>
    `<svg x="${x}" y="${y}" width="${edge}" height="${edge}" viewBox="211.63 124.97 171.60 171.60">${inner}</svg>`
  const tile = '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">'
    + `<rect x="32" y="32" width="960" height="960" rx="210" fill="#fff"/><g id="tray-glyph">${mark(172, 172, 680)}</g></svg>`
  for (const variant of ['icon', 'icon-macos', 'icon-windows']) {
    await writeFile(`${root}resources/${variant}.svg`, tile)
    await sharp(Buffer.from(tile)).png().toFile(`${root}resources/${variant}.png`)
  }
  const entries = await renderTrayIconEntries(Buffer.from(tile))
  await writeFile(`${root}resources/tray-windows.ico`, packIco(entries))
  const banner = (dark: boolean) => '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="196">'
    + `<rect width="600" height="196" fill="${dark ? '#202124' : '#ffffff'}"/>${mark(34, 48, 100)}`
    + `<g fill="${dark ? '#ffffff' : '#172334'}" font-family="PingFang SC,Microsoft YaHei,sans-serif">`
    + `<text x="160" y="92" font-size="38" font-weight="600">${name}</text>`
    + `<text x="160" y="133" font-size="25">${tagline}</text></g></svg>`
  for (const dark of [false, true]) {
    for (const scale of [1, 2]) {
      await sharp(Buffer.from(banner(dark))).resize(600 * scale, 196 * scale).png()
        .toFile(`${root}installer/assets/brand${dark ? '-dark' : ''}${scale === 2 ? '-2x' : ''}.png`)
    }
  }
  const sidebar = '<svg xmlns="http://www.w3.org/2000/svg" width="164" height="314">'
    + `<rect width="164" height="314" fill="#f4f7fb"/>${mark(32, 72, 100)}</svg>`
  await sharp(Buffer.from(sidebar)).png().toFile(`${root}installer/assets/uninstaller-sidebar.png`)
  const welcome = `<svg xmlns="http://www.w3.org/2000/svg" width="472" height="40">${mark(0, 0, 40)}`
    + `<text x="54" y="28" fill="#172334" font-family="PingFang SC,Microsoft YaHei,sans-serif" font-size="23">${name} · ${tagline}</text></svg>`
  await writeFile(`${root}renderer/assets/welcome-brand.svg`, welcome)
}

await main()
