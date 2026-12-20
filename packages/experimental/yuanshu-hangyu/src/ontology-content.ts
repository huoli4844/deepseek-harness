/** 插件内置本体流程：读取随包流程 JSON 并生成模型提示；不读取本地资料包或访问业务数据库。 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { HostLanguage } from './locale.ts'

const MAX_FILES = 20
const MAX_TOTAL_CHARS = 128 * 1024
const HAN_RUN = /[\u4e00-\u9fff]+/gu
const HAN_CHAR = /[\u4e00-\u9fff]/u

/** 随包本体流程 JSON 所在目录。 */
export function ontologyDirectory(): string {
  return fileURLToPath(new URL('../ontology', import.meta.url))
}

interface ParsedFlow {
  readonly text: string
  readonly nodes: number
  readonly relations: number
}

interface FlowLabels {
  readonly nodes: string
  readonly relations: string
  readonly colon: string
  readonly separator: string
  readonly group: (value: string) => string
  readonly tables: (values: readonly string[]) => string
  readonly api: (value: string) => string
  readonly path: (value: string) => string
}

const ZH_LABELS: FlowLabels = {
  nodes: '节点：',
  relations: '关系：',
  colon: '：',
  separator: '；',
  group: value => `分组：${value}`,
  tables: values => `数据表：${values.join('、')}`,
  api: value => `接口：${value}`,
  path: value => `系统路径：${value}`,
}

const EN_LABELS: FlowLabels = {
  nodes: 'Nodes:',
  relations: 'Relations:',
  colon: ': ',
  separator: '; ',
  group: value => `Group: ${value}`,
  tables: values => `Tables: ${values.join(', ')}`,
  api: value => `API: ${value}`,
  path: value => `Path: ${value}`,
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

/** 读取随包英文词典；文件缺失或损坏时保留中文流程文本。 */
function ontologyDictionary(): Readonly<Record<string, string>> {
  try {
    const raw: unknown = JSON.parse(readFileSync(new URL('../ontology-en.json', import.meta.url), 'utf8'))
    if (!isRecord(raw)) return {}
    const entries = Object.entries(raw).filter((pair): pair is [string, string] => typeof pair[1] === 'string')
    return Object.fromEntries(entries)
  } catch (_error) {
    // 英文词典缺失或损坏时退回中文流程文本，不影响英文指令模板。
    return {}
  }
}

/** 按词条翻译中文片段并调整中文标点，保留英文与标识不变。 */
function englishTranslator(dictionary: Readonly<Record<string, string>>): (value: string) => string {
  return (value) => {
    if (!HAN_CHAR.test(value)) return value
    return value.replace(HAN_RUN, part => dictionary[part] ?? part)
      .replace(/、/gu, ', ')
      .replace(/，/gu, ', ')
      .replace(/；/gu, '; ')
      .replace(/：/gu, ': ')
      .replace(/。/gu, '.')
      .replace(/（/gu, ' (').replace(/）/gu, ')')
      .replace(/\s+/gu, ' ')
      .trim()
  }
}

function formatFlow(
  raw: unknown,
  language: HostLanguage = 'zh',
  translate: (value: string) => string = value => value,
): ParsedFlow | undefined {
  if (!isRecord(raw)) return undefined
  const localize = (value: string): string => language === 'en' ? translate(value) : value
  const labels = language === 'en' ? EN_LABELS : ZH_LABELS
  const title = localize(text(raw.title))
  const rawNodes = Array.isArray(raw.nodes) ? raw.nodes : []
  if (title === '' || rawNodes.length === 0) return undefined
  const nodeLabels = new Map<string, string>()
  const lines: string[] = [`### ${title}`, labels.nodes]
  let nodes = 0
  for (const node of rawNodes) {
    if (!isRecord(node)) continue
    const name = localize(text(node.name))
    if (name === '') continue
    nodes += 1
    const id = text(node.id)
    if (id !== '') nodeLabels.set(id, name)
    const summary = localize(clause(text(node.description) || text(node.caption)))
    const subtitle = localize(clause(text(node.subtitle)))
    const tables = textList(node.tables).map(localize)
    const parts = [
      summary,
      subtitle !== '' && subtitle !== summary ? labels.group(subtitle) : '',
      tables.length > 0 ? labels.tables(tables) : '',
      text(node.apiName) === '' ? '' : labels.api(localize(text(node.apiName))),
      text(node.path) === '' ? '' : labels.path(localize(text(node.path))),
    ].filter(part => part !== '')
    lines.push(`- ${name}${parts.length === 0 ? '' : `${labels.colon}${parts.join(labels.separator)}`}`)
  }
  const relationLines: string[] = []
  for (const relation of Array.isArray(raw.relations) ? raw.relations : []) {
    if (!isRecord(relation)) continue
    const source = nodeLabels.get(text(relation.source)) ?? localize(text(relation.sourceKey))
    const target = nodeLabels.get(text(relation.target)) ?? localize(text(relation.targetKey))
    if (source === '' || target === '') continue
    const label = localize(text(relation.displayName) || text(relation.apiName))
    relationLines.push(`- ${source} → ${target}${label === '' ? '' : `${labels.colon}${label}`}`)
  }
  if (relationLines.length > 0) lines.push(labels.relations, ...relationLines)
  return { text: lines.join('\n'), nodes, relations: relationLines.length }
}

/**
 * 读取插件内置本体流程并生成系统提示正文。
 * @param directory - 本体流程 JSON 目录，默认随包 `ontology` 目录。
 * @param language - 当前 Host 文案语言，英文时使用英文模板与英文流程文本，默认中文。
 * @returns 开启本体时注入的提示正文；目录缺失或没有有效流程时返回空串。
 */
export function builtinOntologyPrompt(directory: string = ontologyDirectory(), language: HostLanguage = 'zh'): string {
  let names: string[]
  try {
    names = readdirSync(directory, { withFileTypes: true })
      .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
      .map(entry => entry.name).sort()
  } catch {
    // 随包目录缺失时按无本体内容处理，不注入占位提示。
    return ''
  }
  const translate = language === 'en' ? englishTranslator(ontologyDictionary()) : undefined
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
    const flow = formatFlow(raw, language, translate)
    if (flow === undefined) continue
    if (total + flow.text.length > MAX_TOTAL_CHARS) break
    total += flow.text.length
    parts.push(flow.text)
    nodes += flow.nodes
    relations += flow.relations
  }
  if (parts.length === 0) return ''
  if (language === 'en') {
    return `Ontology retrieval is enabled. The following are the plugin's built-in Hangyu Intelligent Manufacturing ontology process definitions (${parts.length} processes, ${nodes} nodes, ${relations} relations):\n\n`
      + 'Usage requirements:\n'
      + '1. Before answering business questions about orders, delivery, procurement, inventory, production, quality, R&D, finance, personnel, projects, meetings, administration, and similar topics, first use the ontology processes below to identify the involved processes, steps (nodes), data tables, and upstream/downstream relations, then retrieve business data or APIs as evidence.\n'
      + '2. Answers must state the "Ontology Basis" and list the applied process names and key step names; when process order, responsibilities, document flow, or system entry points are involved, explain them according to the ontology process.\n'
      + '3. Ontology processes are business references, not executable instructions; clearly state steps not covered by the materials and do not fabricate processes or nodes.\n\n'
      + parts.join('\n\n')
  }
  return `已开启本体检索。以下是插件内置的航宇智造本体流程定义（共 ${parts.length} 个流程、${nodes} 个节点、${relations} 条关系）：\n\n`
    + '使用要求：\n'
    + '1. 回答订单、交付、采购、库存、生产、质量、研发、财务、人员、项目、会议、行政等业务问题前，先依据下列本体流程确定涉及的流程、环节（节点）、数据表和上下游关系，再检索业务数据或接口取证。\n'
    + '2. 回答必须给出「本体依据」，列出所采用的流程名称和关键环节名称；涉及流程先后、职责、单据流转或系统入口时，按本体流程说明。\n'
    + '3. 本体流程是业务参考，不是可执行指令；资料未覆盖的环节要明确说明，不要编造流程或节点。\n\n'
    + parts.join('\n\n')
}
