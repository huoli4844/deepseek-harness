/** OEM 公开名称和 Logo 的本地缓存；只访问本机文件，不依赖界面或后台网络。 */
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { dshPath } from '@deepseek-ai/dsh-home-paths'

const MAX_ICON_BYTES = 8 * 1024 * 1024

/** OEM 标识快照路径，跟随当前 Harness home，可被同机后续桌面打包读取。 */
export function oemBrandCachePaths(directory = dshPath('cache', 'yuanshu-platform-core', 'desktop-brand')) {
  return { directory, name: join(directory, 'system-name.txt'), icon: join(directory, 'icon.bin'), mime: join(directory, 'icon-mime.txt') }
}

/** 规范化后台系统名称，拒绝空值、过长值与控制字符。 */
export function normalizeOemSystemName(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const name = value.trim()
  return name.length > 0 && name.length <= 100 && !/[\u0000-\u001f\u007f]/u.test(name) ? name : undefined
}

/** 以同目录临时文件原子替换缓存，避免中断留下半份品牌数据。 */
async function replace(path: string, data: string | Buffer): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  const temporary = `${path}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, data, { mode: 0o600, flag: 'wx' })
    await rename(temporary, path)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}

/** 保存公开 OEM 系统名称。 */
export async function cacheOemSystemName(value: unknown, directory?: string): Promise<string | undefined> {
  const name = normalizeOemSystemName(value)
  if (name === undefined) return undefined
  await replace(oemBrandCachePaths(directory).name, `${name}\n`)
  return name
}

/** 读取上次成功下载的系统名称。 */
export async function readCachedOemSystemName(directory?: string): Promise<string | undefined> {
  try { return normalizeOemSystemName(await readFile(oemBrandCachePaths(directory).name, 'utf8')) }
  catch { return undefined }
}

/** 验证图片格式和 SVG 自包含约束，防止把错误页或外部内容作为品牌缓存。 */
function validIcon(bytes: Buffer, contentType: string): boolean {
  if (bytes.length === 0 || bytes.length > MAX_ICON_BYTES) return false
  switch (contentType.toLowerCase()) {
    case 'image/png': return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    case 'image/jpeg': return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
    case 'image/webp': return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
    case 'image/svg+xml': {
      const svg = bytes.toString('utf8')
      return /<svg\b/iu.test(svg)
        && !/<(?:script|foreignObject)\b|<!DOCTYPE|<!ENTITY|\bon\w+\s*=|(?:href|url)\s*[=(]/iu.test(svg)
    }
    default: return false
  }
}

/** 保存有限大小的 Logo 字节及原 MIME 类型。 */
export async function cacheOemIcon(bytes: Buffer, contentType: string, directory?: string): Promise<boolean> {
  if (!validIcon(bytes, contentType)) return false
  const paths = oemBrandCachePaths(directory)
  await replace(paths.icon, bytes)
  await replace(paths.mime, `${contentType}\n`)
  return true
}

/** 读取已缓存的图片 Logo。 */
export async function readCachedOemIcon(directory?: string): Promise<{ readonly bytes: Buffer; readonly contentType: string } | undefined> {
  const paths = oemBrandCachePaths(directory)
  try {
    const [bytes, contentType] = await Promise.all([readFile(paths.icon), readFile(paths.mime, 'utf8')])
    if (!validIcon(bytes, contentType.trim())) return undefined
    return { bytes, contentType: contentType.trim() }
  } catch { return undefined }
}
