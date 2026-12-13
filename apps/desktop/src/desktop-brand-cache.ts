/** 读取 OEM Host 的本地品牌快照；只访问本机文件，不依赖 Electron 或后台网络。 */
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { resolveDshHome } from '@deepseek-ai/dsh-home-paths'

const MAX_LOGO_BYTES = 8 * 1024 * 1024
/** 无有效品牌缓存时的发行名称。 */
export const FALLBACK_NAME = '元枢 · AI 智慧领域大脑'
const FALLBACK_LOGO = resolve(import.meta.dirname, '../resources/yuanshu-logo.svg')

/** 清理系统名称，阻止跨行或路径字符进入 Windows/Electron 资源。 */
export function normalizeDesktopBrandName(value: string): string | undefined {
  const name = value.trim()
  return name.length > 0 && name.length <= 100 && !/[\u0000-\u001f\u007f\\/<>:\x22|?*]/u.test(name) ? name : undefined
}

/** 读取安装包固定的品牌名称；独立元数据不参与 Electron 默认用户目录的推导。 */
export function readPackagedDesktopBrandName(appDirectory: string): string | undefined {
  try {
    const value: unknown = JSON.parse(readFileSync(resolve(appDirectory, 'package.json'), 'utf8'))
    if (typeof value !== 'object' || value === null || !('dshDesktopProductName' in value)) return undefined
    return typeof value.dshDesktopProductName === 'string' ? normalizeDesktopBrandName(value.dshDesktopProductName) : undefined
  } catch { return undefined }
}

/** 读取受限权限下的本地 OEM 快照，缓存不可读时返回已提交的品牌资产。 */
export function readDesktopBrandCacheName(home = resolveDshHome()): string | undefined {
  try { return normalizeDesktopBrandName(readFileSync(resolve(home, 'cache', 'yuanshu-platform-core', 'desktop-brand', 'system-name.txt'), 'utf8')) }
  catch { return undefined }
}

/** 读取本地 OEM 快照；缓存不可读时返回已提交的品牌资产。 */
export async function loadDesktopBrandCache(home = resolveDshHome()): Promise<{
  readonly name: string
  readonly logo: Buffer
  readonly cached: boolean
}> {
  const directory = resolve(home, 'cache', 'yuanshu-platform-core', 'desktop-brand')
  const name = readDesktopBrandCacheName(home) ?? FALLBACK_NAME
  try {
    const [logo, rawType] = await Promise.all([
      readFile(resolve(directory, 'icon.bin')),
      readFile(resolve(directory, 'icon-mime.txt'), 'utf8'),
    ])
    if (logo.length === 0 || logo.length > MAX_LOGO_BYTES
      || !/^image\/(?:png|jpeg|webp|svg\+xml)$/iu.test(rawType.trim())) throw new Error('invalid brand cache')
    return { name, logo, cached: true }
  } catch {
    return { name, logo: await readFile(FALLBACK_LOGO), cached: false }
  }
}

/** 构建资源编码为数据 URI，供 SVG 生成器安全嵌入。 */
export function desktopBrandLogoDataUri(logo: Buffer): string {
  return `data:image/png;base64,${logo.toString('base64')}`
}
