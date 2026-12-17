/** 从命令执行参数中提取实际读取的业务资料文件，避免通过 cat 或脚本读取的数据集从证据链遗漏。 */
import { businessDataKeys } from './business-map.ts'

const READ_COMMAND = /\b(?:cat|head|tail|less|more|sed|awk|grep|rg|jq|sort|uniq|cut|python3?|node|tsx|npx|sqlite3)\b/u
const READ_CALL = /(?:open|readFile|readFileSync)\s*\(/u
const METADATA_COMMAND = /^\s*(?:wc|ls|stat|file|du|find|tree)\b/u
const FILE_PATH = /(?:data|inputs|results|sources)\/[\w\u4e00-\u9fff./*-]+?\.(?:json|jsonl|csv|md)/gu
const VARIABLE_PATH = /(?:data|inputs|results|sources)\/(?:\$([A-Za-z_]\w*)|\$\{([A-Za-z_]\w*)\})\.(json|jsonl|csv|md)/gu
const SCRIPT_RUNNER = /\b(?:python3?|node|tsx|npx)\b/u

function loopValues(command: string): ReadonlyMap<string, readonly string[]> {
  const loops = new Map<string, string[]>()
  for (const match of command.matchAll(/for\s+([A-Za-z_]\w*)\s+in\s+([^;\n]+)/gu)) {
    const name = match[1] ?? ''
    const values = (match[2] ?? '').trim().split(/\s+/u).filter(value => value !== '')
    if (name !== '' && values.length > 0) loops.set(name, values)
  }
  return loops
}

function expandGlob(path: string, keys: readonly string[]): readonly string[] {
  if (!path.includes('*')) return [path]
  const match = /^data\/([^/]+)\.(json|jsonl|csv|md)$/u.exec(path)
  if (match === null) return []
  const glob = (match[1] ?? '').replace(/[.+?^${}()|[\]\\]/gu, '\\$&').replace(/\*/gu, '.*')
  const pattern = new RegExp(`^${glob}$`, 'u')
  const extension = match[2] ?? ''
  return keys.filter(key => pattern.test(key)).map(key => `data/${key}.${extension}`)
}

function segmentFiles(segment: string, loops: ReadonlyMap<string, readonly string[]>,
  keys: readonly string[]): readonly string[] {
  if (METADATA_COMMAND.test(segment) || (!READ_COMMAND.test(segment) && !READ_CALL.test(segment))) return []
  const found: string[] = []
  for (const match of segment.matchAll(FILE_PATH)) {
    found.push(...expandGlob(match[0], keys))
  }
  for (const match of segment.matchAll(VARIABLE_PATH)) {
    const name = match[1] ?? match[2] ?? ''
    const directory = match[0].slice(0, match[0].indexOf('/'))
    const extension = match[3] ?? ''
    for (const value of loops.get(name) ?? []) {
      const base = value.replace(/\.(?:json|jsonl|csv|md)$/u, '')
      found.push(`${directory}/${base}.${extension}`)
    }
  }
  return found
}

function scriptFiles(command: string, keys: readonly string[]): readonly string[] {
  if (!SCRIPT_RUNNER.test(command)) return []
  const directories = new Set<string>()
  for (const match of command.matchAll(/(?:data|inputs|results|sources)\//gu)) {
    directories.add(match[0].slice(0, -1))
  }
  if (directories.size === 0) return []
  const known = new Set(keys)
  const found: string[] = []
  for (const match of command.matchAll(/['"]([A-Za-z][\w-]*)['"]/gu)) {
    const key = match[1] ?? ''
    if (!known.has(key)) continue
    for (const directory of directories) found.push(`${directory}/${key}.json`)
  }
  return found
}

/**
 * 从 bash 命令中提取实际读取的业务数据集与口径文档路径。
 * @param command - 本次工具调用执行的 shell 命令。
 * @returns 去重后的业务文件路径列表。
 */
export function commandBusinessFiles(command: string): readonly string[] {
  if (command.trim() === '') return []
  const keys = businessDataKeys()
  const loops = loopValues(command)
  const found = new Set<string>()
  for (const part of command.split(/\n|;|&&|\|\|/u)) {
    for (const file of segmentFiles(part.trim(), loops, keys)) found.add(file)
  }
  for (const file of scriptFiles(command, keys)) found.add(file)
  return [...found]
}
