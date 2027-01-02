/** 对话交付文件同步到个人网盘；仅处理当前员工会话中已声明且位于工作区内的文件。 */
import { createHash } from 'node:crypto'
import { createReadStream, openAsBlob } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { basename, isAbsolute, relative, sep } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-workspace'
import type { BusinessForms } from './plugins/yuanshu-business-forms/index.ts'

const MAX_BYTES = 512 * 1024 * 1024
interface Credential { readonly authorization: string; readonly tenant: string }

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

function workspaceName(root: string, title?: string): string {
  let hash = 2166136261
  for (const character of root) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  const name = (title?.trim() || basename(root)).replace(/[\\/\u0000-\u001f]/gu, '／').slice(0, 230)
  return `${name}-${(hash >>> 0).toString(16).padStart(8, '0')}`
}

function contained(root: string, path: string): boolean {
  const part = relative(root, path)
  return part !== '' && part !== '..' && !part.startsWith(`..${sep}`) && !isAbsolute(part)
}

async function request(api: string, path: string, credential: Credential, signal: AbortSignal,
  init?: RequestInit): Promise<Record<string, unknown>> {
  const base = (init?.method ?? 'GET') === 'GET' ? '/api/v1/apps/deepseek-harness' : '/api/v1'
  const response = await fetch(`${api.replace(/\/+$/u, '')}${base}/drive/${path}`, {
    ...init, signal, redirect: 'error',
    headers: { authorization: credential.authorization, 'X-Active-Tenant': credential.tenant,
      ...(init?.headers as Record<string, string> | undefined) },
  })
  if (!response.ok) throw new Error(`网盘请求失败：${response.status}`)
  const body = record(await response.json())
  if (body === undefined || (body.code !== 0 && body.code !== 200)) throw new Error('网盘未确认操作成功')
  return body
}

async function entries(api: string, credential: Credential, parent: number,
  signal: AbortSignal): Promise<readonly Record<string, unknown>[]> {
  const found: Record<string, unknown>[] = []
  for (let page = 1; page <= 10_000; page += 1) {
    const query = new URLSearchParams({ area: 'personal', parent: String(parent), page: String(page), page_size: '100' })
    const data = record((await request(api, `entries?${query}`, credential, signal)).data)
    if (data === undefined || !Array.isArray(data.entries) || typeof data.total !== 'number') throw new Error('网盘目录响应无效')
    for (const item of data.entries) {
      const row = record(item)
      if (row !== undefined) found.push(row)
    }
    if (found.length >= data.total) return found
    if (data.entries.length === 0) throw new Error('网盘目录分页不完整')
  }
  throw new Error('网盘目录分页超过限制')
}

async function folder(api: string, credential: Credential, parent: number, name: string, signal: AbortSignal): Promise<number> {
  const lookup = async () => (await entries(api, credential, parent, signal))
    .find(item => item.name === name && item.kind === 'folder')?.id
  const existing = await lookup()
  if (typeof existing === 'number') return existing
  const query = new URLSearchParams({ area: 'personal', parent: String(parent) })
  try {
    const data = record((await request(api, `folders?${query}`, credential, signal, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }),
    })).data)
    if (typeof data?.id !== 'number') throw new Error('网盘未返回目录编号')
    return data.id
  } catch (error) {
    const raced = await lookup()
    if (typeof raced === 'number') return raced
    throw error
  }
}

async function workspaceFolder(api: string, credential: Credential, parent: number, cwd: string,
  title: string | undefined, signal: AbortSignal): Promise<number> {
  const name = workspaceName(cwd, title)
  const folders = await entries(api, credential, parent, signal)
  const exact = folders.find(item => item.kind === 'folder' && item.name === name)
  if (typeof exact?.id === 'number') return exact.id
  const suffix = name.slice(name.lastIndexOf('-'))
  const previous = folders.find(item => item.kind === 'folder'
    && typeof item.name === 'string' && item.name.endsWith(suffix))
  if (typeof previous?.id === 'number') {
    const query = new URLSearchParams({ area: 'personal' })
    await request(api, `entries/${previous.id}?${query}`, credential, signal, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }),
    })
    return previous.id
  }
  return folder(api, credential, parent, name, signal)
}

async function digest(path: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer)
  return hash.digest('hex').slice(0, 16)
}

async function uploadPresented(api: string, credential: Credential, cwd: string, title: string | undefined, original: string,
  signal: AbortSignal): Promise<void> {
  const root = await realpath(cwd)
  const path = await realpath(original)
  if (!contained(root, path)) throw new Error('交付文件不在当前工作区')
  const info = await stat(path)
  if (!info.isFile() || info.size > MAX_BYTES) throw new Error('交付文件类型或大小不符合网盘限制')
  const first = await folder(api, credential, 0, '工作区产物', signal)
  const second = await workspaceFolder(api, credential, first, cwd.replace(/\/+$/u, ''), title, signal)
  const destination = await folder(api, credential, second, '对话交付', signal)
  const hash = await digest(path)
  const checked = await stat(path)
  if (!checked.isFile() || checked.size !== info.size || checked.mtimeMs !== info.mtimeMs) {
    throw new Error('交付文件在同步期间发生变化')
  }
  const name = basename(path)
  const dot = name.lastIndexOf('.')
  const versioned = dot > 0 ? `${name.slice(0, dot)}__${hash}${name.slice(dot)}` : `${name}__${hash}`
  if ((await entries(api, credential, destination, signal)).some(item => item.name === versioned && item.kind === 'file')) return
  const body = new FormData()
  body.append('file', await openAsBlob(path), versioned)
  const query = new URLSearchParams({ area: 'personal', parent: String(destination) })
  await request(api, `upload?${query}`, credential, signal, { method: 'POST', body })
}

/** 监听对话交付事件；失败文件留在内存队列，后续交付事件再触发重试。 */
export function registerPresentedDriveSync(ctx: Context, forms: BusinessForms, api: string): void {
  const pending = new Map<string, { readonly session: string; readonly cwd: string; readonly path: string }>()
  let running = false
  const flush = async () => {
    if (running) return
    running = true
    try {
      for (const [key, item] of pending) {
        let lease: ReturnType<typeof forms.require>
        try { lease = forms.require(item.session) } catch { continue }
        if (lease.session.header.cwd !== item.cwd) { pending.delete(key); continue }
        try {
          const root = await realpath(item.cwd)
          const registry = ctx.get('workspaceRegistry')
          const title = registry === undefined ? undefined : registry.list().find((workspace) => {
            try {
              return registry.environments.mainDirectory(workspace.defaultEnvironmentId) === root
            } catch (error) {
              // 环境记录缺失时跳过该工作区，不影响其他工作区匹配。
              void error
              return false
            }
          })?.title
          await uploadPresented(api, lease.credential, item.cwd, title, item.path, AbortSignal.timeout(10 * 60_000))
          if (pending.get(key) === item) pending.delete(key)
        } catch (error) { ctx.logger.warn('元枢对话交付文件同步失败', error) }
      }
    } finally { running = false }
  }
  ctx.on('session/event', (session, event) => {
    const envelope = record(event)
    if (envelope?.type !== 'deliverables/presented') return
    const data = record(envelope.data)
    if (!Array.isArray(data?.files) || !session.header.cwd) return
    for (const file of data.files) {
      const path = record(file)?.path
      if (typeof path !== 'string' || !isAbsolute(path)) continue
      pending.set(`${session.id}:${path}`, { session: session.id, cwd: session.header.cwd, path })
    }
    void flush()
  })
  ctx.effect(() => () => { pending.clear() }, 'yuanshu: stop presented drive sync')
}
