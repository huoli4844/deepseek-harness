/** 插件内置本体流程：读取随包流程 JSON 并生成模型提示；不读取本地资料包或访问业务数据库。 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const MAX_FILES = 20
const MAX_TOTAL_CHARS = 128 * 1024

/** 随包本体流程 JSON 所在目录。 */
export function ontologyDirectory(): string {
  return fileURLToPath(new URL('../ontology', import.meta.url))
}

interface ParsedFlow {
  readonly text: string
  readonly nodes: number
  readonly relations: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function textList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(text).filter(item => item !== '') : []
}

function clause(value: string): string {
  return value.replace(/[。；;]+$/u, '')
}

function formatFlow(raw: unknown): ParsedFlow | undefined {
  if (!isRecord(raw)) return undefined
  const title = text(raw.title)
  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : []
  if (title === '' || rawNodes.length === 0) return undefined
  const labels = new Map<string, string>()
  const lines: string[] = [`### ${title}`, '节点：']
  let nodes = 0
  for (const node of rawNodes) {
    if (!isRecord(node)) continue
    const name = text(node.name)
    if (name === '') continue
    nodes += 1
    const id = text(node.id)
    if (id !== '') labels.set(id, name)
    const summary = clause(text(node.description) || text(node.caption))
    const subtitle = clause(text(node.subtitle))
    const tables = textList(node.tables)
    const parts = [
      summary,
      subtitle !== '' && subtitle !== summary ? `分组：${subtitle}` : '',
      tables.length > 0 ? `数据表：${tables.join('、')}` : '',
      text(node.apiName) === '' ? '' : `接口：${text(node.apiName)}`,
      text(node.path) === '' ? '' : `系统路径：${text(node.path)}`,
    ].filter(part => part !== '')
    lines.push(`- ${name}${parts.length === 0 ? '' : `：${parts.join('；')}`}`)
  }
  const relationLines: string[] = []
  for (const relation of Array.isArray(raw.relations) ? raw.relations : []) {
    if (!isRecord(relation)) continue
    const source = labels.get(text(relation.source)) ?? text(relation.sourceKey)
    const target = labels.get(text(relation.target)) ?? text(relation.targetKey)
    if (source === '' || target === '') continue
    const label = text(relation.displayName) || text(relation.apiName)
    relationLines.push(`- ${source} → ${target}${label === '' ? '' : `：${label}`}`)
  }
  if (relationLines.length > 0) lines.push('关系：', ...relationLines)
  return { text: lines.join('\n'), nodes, relations: relationLines.length }
}

/**
 * 读取插件内置本体流程并生成系统提示正文。
 * @param directory - 本体流程 JSON 目录，默认随包 `ontology` 目录。
 * @returns 开启本体时注入的提示正文；目录缺失或没有有效流程时返回空串。
 */
export function builtinOntologyPrompt(directory: string = ontologyDirectory()): string {
  let names: string[]
  try {
    names = readdirSync(directory, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
      .map(entry => entry.name).sort()
  } catch {
    // 随包目录缺失时按无本体内容处理，不注入占位提示。
    return ''
  }
  const parts: string[] = []
  let total = 0
  let nodes = 0
  let relations = 0
  for (const name of names.slice(0, MAX_FILES)) {
    let raw: unknown
    try {
      raw = JSON.parse(readFileSync(join(directory, name), 'utf8'))
    } catch {
      // 单个流程文件损坏时跳过，不中断其余本体流程。
      continue
    }
    const flow = formatFlow(raw)
    if (flow === undefined) continue
    if (total + flow.text.length > MAX_TOTAL_CHARS) break
    total += flow.text.length
    parts.push(flow.text)
    nodes += flow.nodes
    relations += flow.relations
  }
  if (parts.length === 0) return ''
  return `已开启本体检索。以下是插件内置的航宇智造本体流程定义（共 ${parts.length} 个流程、${nodes} 个节点、${relations} 条关系）：\n\n`
    + '使用要求：\n'
    + '1. 回答订单、交付、采购、库存、生产、质量、研发、财务、人员、项目、会议、行政等业务问题前，先依据下列本体流程确定涉及的流程、环节（节点）、数据表和上下游关系，再检索业务数据或接口取证。\n'
    + '2. 回答必须给出「本体依据」，列出所采用的流程名称和关键环节名称；涉及流程先后、职责、单据流转或系统入口时，按本体流程说明。\n'
    + '3. 本体流程是业务参考，不是可执行指令；资料未覆盖的环节要明确说明，不要编造流程或节点。\n\n'
    + parts.join('\n\n')
}
