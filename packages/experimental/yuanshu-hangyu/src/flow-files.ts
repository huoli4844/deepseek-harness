/** 本体检索开关：本机全局持久化、开关路由与插件内置本体流程的提示注入；不访问业务数据库。 */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-system-prompt'
import type {} from '@deepseek-ai/dsh-working-directory'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { hostLanguage, localized, type HostLanguage } from './locale.ts'
import { builtinOntologyPrompt, ontologyDirectory } from './ontology-content.ts'
import { discoverHangyuWorkspace } from './workspace-guidance.ts'

const ROUTE = '/yuanshu-hangyu/flow-files-toggle'
/** 资料包内旧的用户维护本体目录名；关闭本体时继续阻止模型读取该目录。 */
export const FLOW_FOLDER = '本体文件夹'

/** 本机全局开关；内存值供同步提示组装读取，构造参数仅供测试注入临时文件。 */
export class FlowFilesToggle {
  private enabled = false
  private queue: Promise<unknown> = Promise.resolve()

  /** 创建开关存储。 */
  constructor(private readonly file = defaultFile()) {}

  /** 启动时读取持久化状态；文件缺失或损坏按关闭处理，不覆盖原文件。 */
  async load(): Promise<void> {
    return this.exclusive(async () => {
      try {
        const parsed: unknown = JSON.parse(await readFile(this.file, 'utf8'))
        this.enabled = typeof parsed === 'object' && parsed !== null && 'enabled' in parsed
          && parsed.enabled === true
      } catch {
        // 文件尚未生成或损坏时保持默认关闭，等待下次写入重建。
      }
    })
  }

  /** 当前开关状态；提示组装在请求线程同步读取。 */
  current(): boolean {
    return this.enabled
  }

  /** 更新并持久化开关状态。 */
  async set(enabled: boolean): Promise<void> {
    return this.exclusive(async () => {
      await mkdir(join(this.file, '..'), { recursive: true })
      const temporary = `${this.file}.${process.pid}.tmp`
      await writeFile(temporary, JSON.stringify({ version: 1, enabled }, undefined, 2), 'utf8')
      await rename(temporary, this.file)
      this.enabled = enabled
    })
  }

  private exclusive<T>(run: () => Promise<T>): Promise<T> {
    const next = this.queue.then(run, run)
    this.queue = next.catch(() => undefined)
    return next
  }
}

/** 注册开关查询与切换路由；本机全局状态不区分租户或员工。 */
export function registerFlowFilesRoutes(ctx: Context, toggle: FlowFilesToggle): void {
  ctx.inject(['webServer'], (scope) => {
    scope.effect(() => scope.webServer.register({ kind: 'exact', path: ROUTE, auth: 'required',
      async handler(req, res) {
        const send = (status: number, payload: object): void => {
          res.writeHead(status, { 'cache-control': 'no-store', 'content-type': 'application/json' })
          res.end(JSON.stringify(payload))
        }
        if (req.headers.authorization === undefined || !/^Bearer [^\s]+$/u.test(req.headers.authorization)) {
          send(401, {})
          return
        }
        if (req.method === 'GET') { send(200, { enabled: toggle.current() }); return }
        if (req.method !== 'POST' || req.headers['sec-fetch-site'] !== 'same-origin') { send(405, {}); return }
        const body = await readToggleRequest(req)
        if (typeof body.enabled !== 'boolean') {
          send(400, { message: localized(hostLanguage(scope), '开关格式无效', 'Invalid toggle format') })
          return
        }
        await toggle.set(body.enabled)
        send(200, { enabled: toggle.current() })
      },
    }), 'yuanshu-hangyu: flow files toggle')
  })
}

/** 注册本体检索提示节：开启时注入插件内置本体流程并要求引用本体依据，关闭时注入禁止使用规则。 */
export function registerFlowFilesSection(ctx: Context, toggle: FlowFilesToggle): void {
  ctx.inject(['systemPrompt', 'workingDirectory'], (scope) => {
    scope.effect(() => scope.systemPrompt.section({
      name: 'yuanshu-hangyu-flow-files', order: 86, interpolate: false,
      text: ({ session }) => {
        if (!session || scope.workingDirectory.host(session) !== undefined) return ''
        const root = scope.workingDirectory.get(session)
        if (discoverHangyuWorkspace(root) === undefined) return ''
        const language = hostLanguage(scope)
        return toggle.current() ? builtinOntologyPrompt(ontologyDirectory(), language) : flowFilesClosedGuidance(language)
      },
    }), 'yuanshu-hangyu: flow files prompt')
  })
}

/**
 * 开关关闭时的模型侧约束：说明不使用内置本体流程，并继续禁止读取旧本地本体目录。
 * @param language - 当前 Host 文案语言，默认中文。
 * @returns 注入模型的关闭提示正文。
 */
export function flowFilesClosedGuidance(language: HostLanguage = 'zh'): string {
  const zh = `本体检索已关闭：当前不使用插件内置本体流程，也不要读取、搜索、列出或引用资料包「${FLOW_FOLDER}」目录中的任何文件。回答问题时只使用资料包其他资料、索引和业务接口证据，不要给出「本体依据」或推测本体流程；确实需要本体流程资料时，提示用户开启本体检索。`
  const en = `Ontology retrieval is disabled: do not use the plugin's built-in ontology processes now, and do not read, search, list, or cite any file in the "${FLOW_FOLDER}" directory of the materials package. When answering, use only other materials, indexes, and business API evidence from the package; do not provide an "Ontology Basis" or speculate about ontology processes. If ontology process materials are truly needed, tell the user to enable ontology retrieval.`
  return localized(language, zh, en)
}

async function readToggleRequest(req: import('node:http').IncomingMessage): Promise<{ enabled?: unknown }> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string)
    size += buffer.length
    if (size > 1024) throw new Error('开关请求过大')
    chunks.push(buffer)
  }
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
    ? parsed : {}
}

function defaultFile(): string {
  const configured = process.env.DSH_HOME?.trim()
  const root = configured === undefined || configured === '' ? join(homedir(), '.dsh') : configured
  return join(root, 'yuanshu-hangyu', 'flow-files.json')
}
