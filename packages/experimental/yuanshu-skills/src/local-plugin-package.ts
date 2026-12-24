/** 本机已安装插件打包：解析宿主插件包目录并生成上传插件市场所需的 ZIP。 */
import { lstat, readFile, readdir, realpath } from 'node:fs/promises'
import { join } from 'node:path'
import { resolveBundleDir } from '@deepseek-ai/dsh-app-boot'
import { zipSync } from 'fflate'

const MAX_BYTES = 50 * 1024 * 1024
const MAX_FILES = 2000
const SKIPPED_DIRECTORIES = new Set(['node_modules', '.git'])
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/u

/** 宿主配置中的 profile 位置。 */
export interface PluginProfileLocation {
  readonly dir: string
  readonly installAnchor: string
}

/** 本机插件打包失败。 */
export class LocalPluginPackageError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

function archiveFileName(name: string, version: string | undefined): string {
  const suffix = version === undefined || version.trim() === '' ? '' : `-${version.trim()}`
  return `${name.replace(/^@[^/]+\//u, '').replace(/[^a-zA-Z0-9._-]+/gu, '-')}${suffix}.zip`
}

/**
 * 打包指定插件包目录，跳过符号链接与依赖目录并限制大小。
 * @param directory - 已解析的插件包目录。
 * @param name - 插件包名。
 * @param version - 插件版本，用于生成 ZIP 文件名。
 * @returns ZIP 文件名与字节。
 */
export async function packageBundleDirectory(directory: string, name: string, version?: string): Promise<{
  readonly filename: string
  readonly archive: Uint8Array
}> {
  const realDirectory = await realpath(directory).catch(() => undefined)
  if (realDirectory === undefined) throw new LocalPluginPackageError(404, '本机没有找到该插件包目录')
  const info = await lstat(realDirectory).catch(() => undefined)
  if (info?.isDirectory() !== true) throw new LocalPluginPackageError(404, '本机没有找到该插件包目录')
  const files: Record<string, Uint8Array> = {}
  let total = 0
  const walk = async (folder: string, prefix: string): Promise<void> => {
    const entries = await readdir(folder, { withFileTypes: true })
    entries.sort((left, right) => left.name.localeCompare(right.name))
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory() && SKIPPED_DIRECTORIES.has(entry.name)) continue
      if (!entry.isFile() && !entry.isDirectory()) continue
      const key = prefix === '' ? entry.name : `${prefix}/${entry.name}`
      const path = join(folder, entry.name)
      if (entry.isDirectory()) { await walk(path, key); continue }
      const bytes = new Uint8Array(await readFile(path))
      total += bytes.byteLength
      if (total > MAX_BYTES || Object.keys(files).length >= MAX_FILES) {
        throw new LocalPluginPackageError(413, '插件包超过大小或文件数限制')
      }
      files[key] = bytes
    }
  }
  await walk(realDirectory, '')
  if (Object.keys(files).length === 0) throw new LocalPluginPackageError(400, '插件包目录为空')
  const archive = zipSync(files)
  if (archive.byteLength > MAX_BYTES) throw new LocalPluginPackageError(413, '插件包超过大小限制')
  return { filename: archiveFileName(name, version), archive }
}

/**
 * 读取本机已安装插件并打包为 ZIP。
 * @param profile - 宿主 profile 位置。
 * @param name - 宿主插件管理器列出的插件包名。
 * @returns ZIP 文件名与字节。
 */
export async function packageInstalledPlugin(profile: PluginProfileLocation, name: string): Promise<{
  readonly filename: string
  readonly archive: Uint8Array
}> {
  if (!PACKAGE_NAME.test(name)) throw new LocalPluginPackageError(400, '插件名称不合法')
  let directory: string
  try {
    directory = resolveBundleDir('dsh', name, profile.installAnchor, profile.dir)
  } catch (_error) {
    throw new LocalPluginPackageError(404, '本机没有找到该插件包')
  }
  const manifest = await readFile(join(directory, 'package.json'), 'utf8')
    .then(text => JSON.parse(text) as { readonly version?: unknown })
    .catch(() => undefined)
  const version = typeof manifest?.version === 'string' ? manifest.version : undefined
  return packageBundleDirectory(directory, name, version)
}
