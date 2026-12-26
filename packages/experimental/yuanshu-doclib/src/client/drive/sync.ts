/** 工作区文件同步：递归扫描当前工作区，以内容摘要保留更新版本；不依赖 React。 */
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { fetchWorkspaceBlob } from '../workspace-actions.ts'
import type { WorkspaceFilesRemote } from '../workspace-source.ts'
import { createDriveFolder, listDrive, renameDriveFolder, uploadDrive, type DriveEntry } from './source.ts'

/** 同步目标：当前工作区及其已绑定的会话。 */
export interface SyncWorkspace {
  readonly root: string
  readonly sessionId: string
  readonly title?: string | undefined
}

// 这些目录属于版本控制或可重建的依赖缓存，不是用户在工作区生成的文件。
const INFRASTRUCTURE_DIRS = new Set(['.git', 'node_modules', '.pnpm', '.cache'])
const MAX_DEPTH = 30
const MAX_BYTES = 512 * 1024 * 1024

async function workspaceEntries(remote: WorkspaceFilesRemote, sessionId: string, path: string,
  signal: AbortSignal) {
  const result = await remote.workspaceFiles.list(sessionId as SessionId, { path }, signal)
  if (!result.ok) throw new Error(`工作区目录读取失败：${result.error.code}`)
  if (result.value.truncated) throw new Error(`工作区目录条目被截断：${path}`)
  return result.value.entries
}

async function fileVersion(remote: WorkspaceFilesRemote, sessionId: string, path: string,
  signal: AbortSignal): Promise<string | undefined> {
  const result = await remote.workspaceFiles.stat(sessionId as SessionId, { path }, signal)
  return result.ok ? result.value.version : undefined
}

async function allEntries(parent: number, signal: AbortSignal): Promise<readonly DriveEntry[]> {
  const first = await listDrive('personal', parent, 1, signal)
  const entries = [...first.entries]
  for (let page = 2; page <= Math.ceil(first.total / 100); page += 1) {
    const next = await listDrive('personal', parent, page, signal)
    if (next.entries.length === 0) break
    entries.push(...next.entries)
  }
  if (entries.length < first.total) throw new Error('网盘目录分页不完整')
  return entries
}

async function ensureFolder(parent: number, name: string, signal: AbortSignal): Promise<number> {
  const found = (await allEntries(parent, signal)).find(item => item.name === name && item.kind === 'folder')
  if (found !== undefined) return found.id
  try { return await createDriveFolder(parent, name, signal) } catch (error) {
    // 两个窗口同时同步时，一方可能已创建目录；重新列出即可确认。
    const raced = (await allEntries(parent, signal)).find(item => item.name === name && item.kind === 'folder')
    if (raced !== undefined) return raced.id
    throw error
  }
}

function safeName(relative: string): string {
  return relative.replaceAll('/', '／')
}

function temporary(name: string): boolean {
  return name === '.DS_Store' || name.startsWith('~$') || name.endsWith('.tmp') || name.endsWith('.part')
}

function workspaceName(root: string, title?: string): string {
  let hash = 2166136261
  for (const character of root) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  const name = (title?.trim() || root.slice(root.lastIndexOf('/') + 1))
    .replace(/[\\/\u0000-\u001f]/gu, '／').slice(0, 230)
  return `${name}-${(hash >>> 0).toString(16).padStart(8, '0')}`
}

async function ensureWorkspaceFolder(parent: number, root: string, title: string | undefined,
  signal: AbortSignal): Promise<number> {
  const desired = workspaceName(root, title)
  const folders = (await allEntries(parent, signal)).filter(item => item.kind === 'folder')
  const exact = folders.find(item => item.name === desired)
  if (exact !== undefined) return exact.id
  const suffix = desired.slice(desired.lastIndexOf('-'))
  const previous = folders.find(item => item.name.endsWith(suffix))
  if (previous !== undefined) {
    await renameDriveFolder(previous.id, desired, signal)
    return previous.id
  }
  return ensureFolder(parent, desired, signal)
}

async function versionName(relative: string, blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  const hash = [...new Uint8Array(digest)].slice(0, 8).map(byte => byte.toString(16).padStart(2, '0')).join('')
  const name = safeName(relative)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? `${name.slice(0, dot)}__${hash}${name.slice(dot)}` : `${name}__${hash}`
}

/**
 * 递归同步工作区文件，跳过相同内容并保留不同版本。
 * @param remote - 本机工作区文件服务。
 * @param workspace - 工作区根目录及其授权会话。
 * @param signal - 取消本次同步的信号。
 * @param onDirectory - 将扫描到的绝对目录路径交给监听器。
 * @param syncedVersions - 按工作区相对路径记录已同步的文件版本。
 * @returns 本次新增的云端文件数。
 */
export async function syncWorkspaceOutputs(
  remote: WorkspaceFilesRemote,
  workspace: SyncWorkspace,
  signal: AbortSignal,
  onDirectory?: (absolutePath: string) => void,
  syncedVersions?: Map<string, string>,
): Promise<number> {
  const root = workspace.root.replace(/\/+$/u, '')
  onDirectory?.(root)
  const rootEntries = await workspaceEntries(remote, workspace.sessionId, root, signal)
  const eligible = rootEntries.filter(item => !temporary(item.name)
    && (item.type === 'file' || item.type === 'directory' && !INFRASTRUCTURE_DIRS.has(item.name)))
  const workspaceFolder = await ensureWorkspaceFolder(await ensureFolder(0, '工作区产物', signal),
    root, workspace.title, signal)
  if (eligible.length === 0) return 0
  const uploaded = new Map<number, Set<string>>()
  const scan = async (relative: string, parent: number, depth: number,
    listed?: readonly typeof rootEntries[number][]): Promise<number> => {
    if (depth > MAX_DEPTH) throw new Error('工作区目录层级超过同步限制')
    const absolute = relative === '' ? root : `${root}/${relative}`
    if (listed === undefined) onDirectory?.(absolute)
    const entries = listed ?? await workspaceEntries(remote, workspace.sessionId, absolute, signal)
    let count = 0
    for (const item of entries) {
      if (signal.aborted) throw signal.reason
      if (temporary(item.name)) continue
      const child = relative === '' ? item.name : `${relative}/${item.name}`
      if (item.type === 'directory') {
        if (INFRASTRUCTURE_DIRS.has(item.name)) continue
        const childParent = await ensureFolder(parent, item.name, signal)
        count += await scan(child, childParent, depth + 1)
        continue
      }
      if (item.type !== 'file') continue
      if (item.size === undefined || item.size > MAX_BYTES) throw new Error(`产物文件大小无法同步：${child}`)
      const filePath = `${absolute}/${item.name}`
      const before = syncedVersions === undefined ? undefined
        : await fileVersion(remote, workspace.sessionId, filePath, signal)
      if (before !== undefined && syncedVersions?.get(child) === before) continue
      const blob = await fetchWorkspaceBlob({ sessionId: workspace.sessionId, root }, child, signal)
      if (blob.size > MAX_BYTES) throw new Error(`工作区文件超过网盘上限：${child}`)
      if (before !== undefined && await fileVersion(remote, workspace.sessionId, filePath, signal) !== before) continue
      const name = await versionName(item.name, blob)
      let names = uploaded.get(parent)
      if (names === undefined) {
        names = new Set((await allEntries(parent, signal)).map(entry => entry.name))
        uploaded.set(parent, names)
      }
      if (!names.has(name)) {
        await uploadDrive('personal', parent, new File([blob], name, { type: blob.type }), signal)
        names.add(name)
        count += 1
      }
      if (before !== undefined && syncedVersions !== undefined
        && await fileVersion(remote, workspace.sessionId, filePath, signal) === before) {
        syncedVersions.set(child, before)
      }
    }
    return count
  }
  return scan('', workspaceFolder, 0, eligible)
}
