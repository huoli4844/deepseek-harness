/** 本体检索关闭时的文件访问拦截：在工具派发前拒绝读取、搜索或终端访问资料包「本体文件夹」；不写文件，不访问业务数据库。 */
import type { Context } from '@deepseek-ai/cordis'
import type { ToolExecution, ToolGuard } from '@deepseek-ai/dsh-tools'
import type { WorkingDirectoryService } from '@deepseek-ai/dsh-working-directory'
import { realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { FLOW_FOLDER, type FlowFilesToggle } from './flow-files.ts'
import { hostLanguage, localized, type HostLanguage } from './locale.ts'
import { discoverHangyuWorkspace } from './workspace-guidance.ts'

function closedReason(kind: 'file' | 'search' | 'terminal', language: HostLanguage): string {
  if (kind === 'file') {
    return localized(language,
      `本体检索已关闭：禁止读取、修改或引用资料包「${FLOW_FOLDER}」中的任何文件。请只使用资料包其他资料和业务接口回答；确实需要本体流程资料时，提示用户开启本体检索。`,
      `Ontology retrieval is disabled: reading, modifying, or citing any file in the materials package's "${FLOW_FOLDER}" directory is prohibited. Answer using only other materials in the package and business APIs; if ontology process materials are truly needed, tell the user to enable ontology retrieval.`)
  }
  if (kind === 'search') {
    return localized(language,
      `本体检索已关闭：搜索范围包含资料包「${FLOW_FOLDER}」，本次搜索已被拒绝。请把搜索范围限定到资料包其他目录（如 data、indexes）或直接读取明确文件；确实需要本体流程资料时，提示用户开启本体检索。`,
      `Ontology retrieval is disabled: the search scope includes the materials package's "${FLOW_FOLDER}" directory, so this search was denied. Limit the search scope to other directories in the package (such as data or indexes) or read a specific file directly; if ontology process materials are truly needed, tell the user to enable ontology retrieval.`)
  }
  return localized(language,
    `本体检索已关闭：禁止通过终端访问、列出或搜索资料包「${FLOW_FOLDER}」。请只使用资料包其他资料和业务接口回答；确实需要本体流程资料时，提示用户开启本体检索。`,
    `Ontology retrieval is disabled: accessing, listing, or searching the materials package's "${FLOW_FOLDER}" directory through the terminal is prohibited. Answer using only other materials in the package and business APIs; if ontology process materials are truly needed, tell the user to enable ontology retrieval.`)
}

/** 目标路径相对被禁止目录的位置。 */
type PathRelation = 'inside' | 'ancestor' | 'outside'

/** 注册本体关闭时的工具守卫；打开后守卫直接放行，不改变任何工具本身。 */
export function registerFlowFilesGuard(ctx: Context, toggle: FlowFilesToggle): void {
  ctx.inject(['tools', 'workingDirectory'], (scope) => {
    const guard: ToolGuard = execution => guardFlowAccess(execution, toggle.current(), scope.workingDirectory, hostLanguage(scope))
    scope.effect(() => scope.tools.guard(guard), 'yuanshu-hangyu: flow files guard')
  })
}

/**
 * 判断一次工具调用是否触碰被关闭的资料包本体目录。
 * @param execution - 即将派发的工具调用。
 * @param enabled - 本体检索开关当前状态；开启时一律放行。
 * @param workingDirectory - 按会话解析本地工作目录与远端执行主机的服务。
 * @param language - 当前 Host 文案语言，默认中文。
 * @returns 拒绝原因；允许执行时返回 undefined。
 */
export function guardFlowAccess(
  execution: Readonly<ToolExecution>,
  enabled: boolean,
  workingDirectory: Pick<WorkingDirectoryService, 'get' | 'host'>,
  language: HostLanguage = 'zh',
): string | undefined {
  if (enabled) return undefined
  const session = execution.agent?.session
  if (session === undefined || workingDirectory.host(session) !== undefined) return undefined
  const cwd = workingDirectory.get(session)
  const directory = discoverHangyuWorkspace(cwd)
  if (directory === undefined) return undefined
  const context: DenyContext = {
    cwd,
    forbidden: canonicalPath(join(cwd, directory, FLOW_FOLDER)),
    tokens: forbiddenTokens(cwd, directory),
  }
  const args = isRecord(execution.arguments) ? execution.arguments : undefined
  switch (execution.name) {
    case 'read':
    case 'read_image':
    case 'edit':
    case 'write':
      return pathDenied(args?.file_path, context) ? closedReason('file', language) : undefined
    case 'str_replace_editor':
      return pathDenied(args?.path, context) ? closedReason('file', language) : undefined
    case 'grep':
    case 'glob':
      return searchDenied(args?.path, context) ? closedReason('search', language) : undefined
    case 'bash':
      return terminalDenied(args, context) ? closedReason('terminal', language) : undefined
    case 'apply_patch':
      return patchDenied(args?.input, context) ? closedReason('file', language) : undefined
    default:
      return genericPaths(execution.arguments).some(path => pathDenied(path, context))
        ? closedReason('file', language) : undefined
  }
}

interface DenyContext {
  readonly cwd: string
  readonly forbidden: string
  readonly tokens: readonly string[]
}

/** 尚未创建的目标向上取最近存在祖先的真实路径，防止符号链接祖先绕过目录判断。 */
export function canonicalPath(target: string): string {
  const absolute = resolve(target)
  let current = absolute
  const suffix: string[] = []
  for (;;) {
    try {
      const real = realpathSync(current)
      return suffix.length === 0 ? real : join(real, ...suffix.reverse())
    } catch (error: unknown) {
      if (!isMissing(error)) return absolute
      const parent = dirname(current)
      if (parent === current) return absolute
      suffix.push(basename(current))
      current = parent
    }
  }
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error
    && (error.code === 'ENOENT' || error.code === 'ENOTDIR')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function within(child: string, parent: string): boolean {
  const rel = relative(parent, child)
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
}

function relationOf(candidate: string, context: DenyContext): PathRelation {
  const target = canonicalPath(isAbsolute(candidate) ? candidate : resolve(context.cwd, candidate))
  if (within(target, context.forbidden)) return 'inside'
  if (within(context.forbidden, target)) return 'ancestor'
  return 'outside'
}

function pathDenied(path: unknown, context: DenyContext): boolean {
  return typeof path === 'string' && path.trim().length > 0 && relationOf(path, context) === 'inside'
}

function searchDenied(path: unknown, context: DenyContext): boolean {
  const candidate = typeof path === 'string' && path.trim().length > 0 ? path : context.cwd
  const relation = relationOf(candidate, context)
  return relation === 'inside' || relation === 'ancestor'
}

function terminalDenied(args: Record<string, unknown> | undefined, context: DenyContext): boolean {
  const workdir = typeof args?.workdir === 'string' && args.workdir.trim().length > 0 ? args.workdir : context.cwd
  if (relationOf(workdir, context) === 'inside') return true
  const command = typeof args?.command === 'string' ? args.command : ''
  return context.tokens.some(token => command.includes(token))
}

function patchDenied(input: unknown, context: DenyContext): boolean {
  if (typeof input !== 'string') return false
  const paths: string[] = []
  for (const line of input.split(/\r?\n/u)) {
    const match = /^\*\*\* (?:Add File|Update File|Delete File|Move to):\s*(.+)$/u.exec(line)
    if (match?.[1] !== undefined) paths.push(match[1].trim())
  }
  if (paths.length > 0) return paths.some(path => pathDenied(path, context))
  return context.tokens.some(token => input.includes(token))
}

const PATH_KEYS = new Set(['file_path', 'filePath', 'path', 'paths'])

function genericPaths(value: unknown, depth = 0): string[] {
  if (depth > 4) return []
  if (Array.isArray(value)) return value.flatMap(item => genericPaths(item, depth + 1))
  if (!isRecord(value)) return []
  const found: string[] = []
  for (const [key, item] of Object.entries(value)) {
    if (typeof item === 'string' && PATH_KEYS.has(key)) found.push(item)
    else if (typeof item === 'object' && item !== null) found.push(...genericPaths(item, depth + 1))
  }
  return found
}

/** 终端命令和补丁文本里可能出现的本体目录写法。 */
function forbiddenTokens(cwd: string, directory: string): readonly string[] {
  const relativeFolder = directory === '.' ? FLOW_FOLDER : join(directory, FLOW_FOLDER)
  return [FLOW_FOLDER, relativeFolder, join(cwd, directory, FLOW_FOLDER), canonicalPath(join(cwd, directory, FLOW_FOLDER))]
}
