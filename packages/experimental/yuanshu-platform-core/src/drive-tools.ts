/** 对话网盘工具：使用当前已验证员工会话，文件操作限定在会话工作区。 */
import { openAsBlob } from 'node:fs'
import { mkdir, open, realpath, stat, unlink } from 'node:fs/promises'
import { basename, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { BusinessForms } from './plugins/yuanshu-business-forms/index.ts'

type Area = 'personal' | 'public'
const textOutput = { schema: { type: 'string' as const }, render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }] }

function inside(root: string, path: string): boolean {
  const part = relative(root, path)
  return part === '' || (!part.startsWith(`..${sep}`) && part !== '..' && !isAbsolute(part))
}

async function apiRequest(api: string, path: string, credential: { authorization: string; tenant: string },
  signal: AbortSignal, init?: RequestInit): Promise<Response> {
  const base = (init?.method ?? 'GET') === 'GET' ? '/api/v1/apps/deepseek-harness' : '/api/v1'
  const response = await fetch(`${api.replace(/\/+$/u, '')}${base}/drive/${path}`, {
    ...init, signal, redirect: 'error',
    headers: { authorization: credential.authorization, 'X-Active-Tenant': credential.tenant,
      ...(init?.headers as Record<string, string> | undefined) },
  })
  if (!response.ok) throw new Error(`网盘操作失败（HTTP ${response.status}）`)
  return response
}

async function list(api: string, credential: { authorization: string; tenant: string }, area: Area,
  parent: number, page: number, signal: AbortSignal): Promise<unknown> {
  const query = new URLSearchParams({ area, parent: String(parent), page: String(page), page_size: '100' })
  const response = await apiRequest(api, `entries?${query}`, credential, signal)
  const result = await response.json() as { code?: number; data?: unknown }
  if (result.code !== 0 && result.code !== 200) throw new Error('网盘目录查询未成功')
  return result.data
}

/** 注册目录查询、下载到当前工作区、从当前工作区上传三个对话动作。 */
export function registerDriveTools(ctx: Context, forms: BusinessForms, api: string): void {
  const current = (exec: { agent?: { id: string; session: { header: { origin?: string; cwd?: string } } } }) => {
    const agent = exec.agent
    if (!agent || agent.session.header.origin === 'subagent') throw new Error('需要已登录的工作台对话')
    const lease = forms.require(agent.id)
    if (lease.session !== agent.session) throw new Error('当前对话未绑定员工身份')
    const cwd = agent.session.header.cwd
    if (!cwd) throw new Error('当前对话没有工作区')
    return { credential: lease.credential, cwd }
  }
  ctx.tools.register(defineTool({
    name: 'yuanshu_drive_list',
    description: '列出当前员工个人网盘或公共网盘的一个目录。默认从根目录开始；查询更多文件时调整 page 或进入返回的文件夹 id。',
    parameters: { area: { type: 'string', required: true }, parent: { type: 'integer' }, page: { type: 'integer' } }, output: textOutput,
    async execute(args, exec) {
      const { credential } = current(exec)
      if (args.area !== 'personal' && args.area !== 'public') throw new Error('area 只能是 personal 或 public')
      const parent = args.parent ?? 0
      if (!Number.isSafeInteger(parent) || parent < 0) throw new Error('目录编号无效')
      const page = args.page ?? 1
      if (!Number.isSafeInteger(page) || page < 1) throw new Error('页码无效')
      return JSON.stringify(await list(api, credential, args.area, parent, page, exec.signal))
    },
  }))
  ctx.tools.register(defineTool({
    name: 'yuanshu_drive_download',
    description: '从个人或公共网盘下载指定文件到当前对话工作区的 downloads 目录。先调用 yuanshu_drive_list 确认文件 id、名称和所属空间；返回本地文件路径。',
    parameters: { area: { type: 'string', required: true }, id: { type: 'integer', required: true },
      name: { type: 'string', required: true } }, output: textOutput,
    async execute(args, exec) {
      const { credential, cwd } = current(exec)
      if (args.area !== 'personal' && args.area !== 'public' || !Number.isSafeInteger(args.id) || args.id <= 0) throw new Error('网盘文件参数无效')
      const name = basename(args.name)
      if (!name || name === '.' || name === '..' || name !== args.name) throw new Error('文件名无效')
      const root = await realpath(cwd)
      const dir = join(root, 'downloads')
      await mkdir(dir, { recursive: true })
      if (!inside(root, await realpath(dir))) throw new Error('下载目录不在当前工作区')
      const response = await apiRequest(api, `entries/${args.id}/download?area=${args.area}`, credential, exec.signal)
      if (!response.body) throw new Error('网盘未返回文件内容')
      const destination = join(dir, name)
      const handle = await open(destination, 'wx')
      try {
        await pipeline(Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
          handle.createWriteStream(), { signal: exec.signal })
      } catch (error) {
        await handle.close().catch(() => {})
        await unlink(destination).catch(() => {})
        throw error
      }
      return JSON.stringify({ downloaded: true, path: destination })
    },
  }))
  ctx.tools.register(defineTool({
    name: 'yuanshu_drive_upload',
    description: '把当前对话工作区内用户指定的文件上传到个人或公共网盘。先用 yuanshu_drive_list 确认目标目录；不可上传工作区外路径。',
    parameters: { area: { type: 'string', required: true }, parent: { type: 'integer' },
      file_path: { type: 'string', required: true } }, output: textOutput,
    async execute(args, exec) {
      const { credential, cwd } = current(exec)
      if (args.area !== 'personal' && args.area !== 'public') throw new Error('网盘空间无效')
      const parent = args.parent ?? 0
      if (!Number.isSafeInteger(parent) || parent < 0) throw new Error('目录编号无效')
      const root = await realpath(cwd)
      const path = await realpath(resolve(root, args.file_path))
      if (!inside(root, path)) throw new Error('仅能上传当前工作区内的文件')
      const info = await stat(path)
      if (!info.isFile() || info.size > 512 * 1024 * 1024) throw new Error('文件类型或大小不符合网盘限制')
      const body = new FormData()
      body.append('file', await openAsBlob(path), basename(path))
      const response = await apiRequest(api, `upload?area=${args.area}&parent=${parent}`, credential, exec.signal, { method: 'POST', body })
      const result = await response.json() as { code?: number }
      if (result.code !== 0 && result.code !== 200) throw new Error('网盘未确认上传成功')
      return JSON.stringify({ uploaded: true, area: args.area, parent, name: basename(path) })
    },
  }))
}
