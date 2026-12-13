/** 本机智能体包目录：只管理显式安装在 DSH_HOME/agents 的包，不修改宿主内置 preset。 */
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { lstat, readFile, readdir, rm } from 'node:fs/promises'
import { zipSync } from 'fflate'
import { AgentStoreError } from './source.ts'

/** 本机可上传的智能体包。 */
export interface LocalAgentPackage {
  readonly code: string
  readonly name: string
  readonly description: string
  readonly version: string
}

/** 获取独立管理的本机智能体目录。 */
export function localAgentsRoot(): string {
  const configured = process.env.DSH_HOME?.trim()
  return join(configured === undefined || configured === '' ? join(homedir(), '.dsh') : configured, 'agents')
}

const SAFE_CODE = /^[a-z][a-z0-9-]{1,80}$/u

function agentDirectory(root: string, code: string): string {
  if (!SAFE_CODE.test(code)) throw new AgentStoreError(400, '智能体编码不合法')
  const path = resolve(root, code)
  if (!path.startsWith(`${resolve(root)}${sep}`)) throw new AgentStoreError(400, '智能体目录不合法')
  return path
}

async function readManifest(root: string, code: string): Promise<{ manifest: string; package: LocalAgentPackage; entrypoint: string }> {
  const dir = agentDirectory(root, code)
  const info = await lstat(dir).catch(() => undefined)
  if (!info?.isDirectory()) throw new AgentStoreError(404, '本机没有可管理的智能体包')
  const manifest = await readFile(join(dir, 'manifest.json'), 'utf8').catch(() => undefined)
  if (manifest === undefined) throw new AgentStoreError(400, '智能体包缺少 manifest.json')
  let data: unknown
  try { data = JSON.parse(manifest) } catch { throw new AgentStoreError(400, '智能体包 manifest.json 格式不正确') }
  if (typeof data !== 'object' || data === null) throw new AgentStoreError(400, '智能体包 manifest.json 格式不正确')
  const record = data as Record<string, unknown>
  if (record.code !== code || typeof record.version !== 'string' || typeof record.entrypoint !== 'string'
    || record.version.trim() === '' || !/^[A-Za-z0-9._/-]+$/u.test(record.entrypoint)
    || record.entrypoint.startsWith('/') || record.entrypoint.split('/').includes('..')) {
    throw new AgentStoreError(400, '智能体包 manifest 与目录不匹配')
  }
  const entry = await lstat(join(dir, record.entrypoint)).catch(() => undefined)
  if (!entry?.isFile()) throw new AgentStoreError(400, '智能体包缺少入口文件')
  return { manifest, entrypoint: record.entrypoint, package: {
    code, name: typeof record.name === 'string' ? record.name : code,
    description: typeof record.description === 'string' ? record.description : '', version: record.version,
  } }
}

/** 列出本机具备有效 manifest 的智能体包。 */
export async function listLocalAgentPackages(root = localAgentsRoot()): Promise<LocalAgentPackage[]> {
  const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
  const packages: LocalAgentPackage[] = []
  for (const entry of entries) {
    if (!entry.isDirectory() || !SAFE_CODE.test(entry.name)) continue
    const result = await readManifest(root, entry.name).catch(() => undefined)
    if (result !== undefined) packages.push(result.package)
  }
  return packages.sort((a, b) => a.name.localeCompare(b.name))
}

/** 打包本机智能体；跳过符号链接并限制压缩前体积。 */
export async function packageLocalAgent(root: string, code: string): Promise<{
  readonly package: LocalAgentPackage
  readonly manifest: string
  readonly archive: Uint8Array
}> {
  const { manifest, package: meta } = await readManifest(root, code)
  const dir = agentDirectory(root, code)
  const files: Record<string, Uint8Array> = {}
  let total = 0
  const walk = async (folder: string, prefix: string): Promise<void> => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue
      const key = prefix === '' ? entry.name : `${prefix}/${entry.name}`
      const path = join(folder, entry.name)
      if (entry.isDirectory()) { await walk(path, key); continue }
      if (!entry.isFile()) continue
      const bytes = new Uint8Array(await readFile(path))
      total += bytes.byteLength
      if (total > 50 * 1024 * 1024 || Object.keys(files).length >= 500) throw new AgentStoreError(413, '智能体包超过大小或文件数限制')
      files[key] = bytes
    }
  }
  await walk(dir, '')
  return { package: meta, manifest, archive: zipSync(files) }
}

/** 卸载本机独立管理的智能体包。 */
export async function uninstallLocalAgent(root: string, code: string): Promise<void> {
  await readManifest(root, code)
  await rm(agentDirectory(root, code), { recursive: true })
}
