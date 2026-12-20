/** 业务资料映射：把航宇工作区的真实文件读取转换为业务数据集、口径规则与可读摘要。 */
import { defaultSessionPanelText, type SessionPanelKey, type SessionPanelText } from '../locales.ts'

/** 解析后的业务文件展示信息。 */
export interface BusinessFileInfo {
  readonly id: string
  readonly kind: 'ontology' | 'dataset'
  readonly kindLabel: string
  readonly glyph: string
  readonly title: string
  readonly displayPath: string
}

const SKIP_FILES = new Set([
  '检索入口.md', '文件目录.md', 'README.md', 'AGENTS.md', 'manifest.json',
])

const DATASET_TITLE_KEYS: Readonly<Record<string, SessionPanelKey>> = {
  annual: 'evidence.dataset.annual',
  factories: 'evidence.dataset.factories',
  orders: 'evidence.dataset.orders',
  workOrders: 'evidence.dataset.workOrders',
  equipment: 'evidence.dataset.equipment',
  people: 'evidence.dataset.people',
  cases: 'evidence.dataset.cases',
  'executive-plants': 'evidence.dataset.executive-plants',
  'executive-decisions': 'evidence.dataset.executive-decisions',
  'executive-metadata': 'evidence.dataset.executive-metadata',
  'factory-profiles': 'evidence.dataset.factory-profiles',
  'cross-factory-transfers': 'evidence.dataset.cross-factory-transfers',
  'equipment-machines': 'evidence.dataset.equipment-machines',
  'equipment-tasks': 'evidence.dataset.equipment-tasks',
  'equipment-maintenance': 'evidence.dataset.equipment-maintenance',
  'energy-baseline': 'evidence.dataset.energy-baseline',
  'energy-structure': 'evidence.dataset.energy-structure',
  'energy-equipment': 'evidence.dataset.energy-equipment',
  'energy-tariff': 'evidence.dataset.energy-tariff',
  'energy-anomalies': 'evidence.dataset.energy-anomalies',
  'energy-measures': 'evidence.dataset.energy-measures',
  'energy-targets': 'evidence.dataset.energy-targets',
  'energy-metering': 'evidence.dataset.energy-metering',
  'agent-agents': 'evidence.dataset.agent-agents',
  'agent-flows': 'evidence.dataset.agent-flows',
  'agent-reviews': 'evidence.dataset.agent-reviews',
  'agent-signals': 'evidence.dataset.agent-signals',
  'agent-resources': 'evidence.dataset.agent-resources',
  'agent-history': 'evidence.dataset.agent-history',
  'agent-cadence': 'evidence.dataset.agent-cadence',
  'agent-systems': 'evidence.dataset.agent-systems',
  'agent-asOf': 'evidence.dataset.agent-asOf',
  'agent-clockAt': 'evidence.dataset.agent-clockAt',
  'agent-interval': 'evidence.dataset.agent-interval',
  'business-personal-events': 'evidence.dataset.business-personal-events',
  'order-cost-templates': 'evidence.dataset.order-cost-templates',
  synchronization: 'evidence.dataset.synchronization',
  'legacy-spatial-scenario': 'evidence.dataset.legacy-spatial-scenario',
  'legacy-cost-orders': 'evidence.dataset.legacy-cost-orders',
  'legacy-cost-products': 'evidence.dataset.legacy-cost-products',
  'legacy-cost-steps': 'evidence.dataset.legacy-cost-steps',
  'legacy-cost-global': 'evidence.dataset.legacy-cost-global',
  'legacy-cost-regions': 'evidence.dataset.legacy-cost-regions',
  'legacy-cost-regional': 'evidence.dataset.legacy-cost-regional',
  'legacy-cost-params': 'evidence.dataset.legacy-cost-params',
  'legacy-cost-scenarios': 'evidence.dataset.legacy-cost-scenarios',
  'legacy-cost-customers': 'evidence.dataset.legacy-cost-customers',
  'legacy-cost-plants': 'evidence.dataset.legacy-cost-plants',
  'legacy-cost-materials': 'evidence.dataset.legacy-cost-materials',
  'legacy-cost-items': 'evidence.dataset.legacy-cost-items',
  'legacy-cost-stages': 'evidence.dataset.legacy-cost-stages',
  'legacy-cost-plant_specific': 'evidence.dataset.legacy-cost-plant_specific',
  'legacy-cost-region': 'evidence.dataset.legacy-cost-region',
  'dispatch-conns': 'evidence.dataset.dispatch-conns',
  'dispatch-sim_events': 'evidence.dataset.dispatch-sim_events',
  'dispatch-ambient': 'evidence.dataset.dispatch-ambient',
  'dispatch-ai_seed': 'evidence.dataset.dispatch-ai_seed',
}

const RULE_DOC_KEYS: Readonly<Record<string, SessionPanelKey>> = {
  '数据字典与关联.md': 'evidence.rule.dataDictionary',
  '成本归集与核算口径.md': 'evidence.rule.costAccounting',
  '能耗分析口径.md': 'evidence.rule.energy',
}

const DATASET_KEYS = Object.keys(DATASET_TITLE_KEYS)

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function baseName(path: string): string {
  const parts = path.replace(/\\/gu, '/').split('/').filter(Boolean)
  return parts[parts.length - 1] ?? path
}

function baseWithoutExt(path: string): string {
  const name = baseName(path)
  const index = name.lastIndexOf('.')
  return index > 0 ? name.slice(0, index) : name
}

function inDirectory(path: string, directory: string): boolean {
  return new RegExp(`(?:^|/)${directory}/`, 'u').test(path)
}

function relativeDisplay(path: string): string {
  const normalized = path.replace(/\\/gu, '/')
  const marker = normalized.match(/\/(?:data|inputs|results|sources|indexes)\/[^/]+$/u)
  if (marker !== null) return marker[0].slice(1)
  const parts = normalized.split('/').filter(Boolean)
  return parts.slice(-2).join('/')
}

/**
 * 将真实读取的文件路径解析为业务证据分类；检索路由与清单文件返回 undefined 表示不进入证据链。
 * @param path - 工具读取的真实文件路径。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 业务数据集或业务口径信息；跳过文件返回 undefined。
 */
export function resolveBusinessFile(
  path: string, t: SessionPanelText = defaultSessionPanelText,
): BusinessFileInfo | undefined {
  if (path.trim() === '') return undefined
  const normalized = path.replace(/\\/gu, '/')
  const name = baseName(normalized)
  if (SKIP_FILES.has(name) || inDirectory(normalized, 'indexes') || normalized.includes('/node_modules/')
    || normalized.includes('/.dsh-created-plugins/')) return undefined
  const ruleKey = RULE_DOC_KEYS[name]
  if (ruleKey !== undefined) {
    return {
      id: `rule:${name}`, kind: 'ontology', kindLabel: t('evidence.kind.rule'), glyph: t('evidence.glyph.rule'),
      title: t(ruleKey), displayPath: relativeDisplay(normalized),
    }
  }
  if (inDirectory(normalized, 'sources')) {
    return {
      id: `rule:${baseWithoutExt(normalized)}`, kind: 'ontology',
      kindLabel: t('evidence.kind.ruleSource'), glyph: t('evidence.glyph.ruleSource'),
      title: t('evidence.file.ruleSourceTitle', { name: baseName(normalized) }), displayPath: relativeDisplay(normalized),
    }
  }
  if (inDirectory(normalized, 'inputs')) {
    return {
      id: `input:${relativeDisplay(normalized)}`, kind: 'dataset',
      kindLabel: t('evidence.kind.input'), glyph: t('evidence.glyph.input'),
      title: t('evidence.file.inputTitle', { name: baseName(normalized) }), displayPath: relativeDisplay(normalized),
    }
  }
  if (inDirectory(normalized, 'results')) {
    return {
      id: `result:${relativeDisplay(normalized)}`, kind: 'dataset',
      kindLabel: t('evidence.kind.result'), glyph: t('evidence.glyph.result'),
      title: t('evidence.file.resultTitle', { name: baseName(normalized) }), displayPath: relativeDisplay(normalized),
    }
  }
  if (inDirectory(normalized, 'data')) {
    const key = baseWithoutExt(normalized)
    const titleKey = DATASET_TITLE_KEYS[key]
    return {
      id: `dataset:${key}`, kind: 'dataset',
      kindLabel: t('evidence.kind.dataset'), glyph: t('evidence.glyph.dataset'),
      title: titleKey === undefined ? t('evidence.file.datasetTitleFallback', { key }) : t(titleKey),
      displayPath: relativeDisplay(normalized),
    }
  }
  if (name.endsWith('.md')) {
    return {
      id: `rule:${baseWithoutExt(normalized)}`, kind: 'ontology',
      kindLabel: t('evidence.kind.rule'), glyph: t('evidence.glyph.rule'),
      title: t('evidence.file.ruleTitle', { name: baseWithoutExt(normalized) }), displayPath: relativeDisplay(normalized),
    }
  }
  if (name.endsWith('.json') || name.endsWith('.csv') || name.endsWith('.jsonl')) {
    return {
      id: `dataset:${relativeDisplay(normalized)}`, kind: 'dataset',
      kindLabel: t('evidence.kind.dataset'), glyph: t('evidence.glyph.dataset'),
      title: t('evidence.file.datasetTitle', { name: baseWithoutExt(normalized) }), displayPath: relativeDisplay(normalized),
    }
  }
  return {
    id: `doc:${relativeDisplay(normalized)}`, kind: 'dataset',
    kindLabel: t('evidence.kind.material'), glyph: t('evidence.glyph.material'),
    title: t('evidence.file.materialTitle', { name }), displayPath: relativeDisplay(normalized),
  }
}

function readContent(text: string): string {
  const match = /<content>([\s\S]*?)<\/content>/iu.exec(text)
  const raw = match === null ? text : match[1] ?? ''
  const lines = raw.split('\n')
  const numbered = lines.filter(line => /^\s*\d+:\s?/u.test(line)).length >= Math.max(1, Math.ceil(lines.length / 2))
  return numbered ? lines.map(line => line.replace(/^\s*\d+:\s?/u, '')).join('\n') : raw
}

function parsedJson(text: string): unknown {
  const content = readContent(text).trim()
  if (content === '' || (!content.startsWith('{') && !content.startsWith('['))) return undefined
  try { return JSON.parse(content) as unknown } catch { return undefined }
}

function recordCount(data: unknown): number | undefined {
  if (Array.isArray(data)) return data.length
  if (!isRecord(data)) return undefined
  if (Array.isArray(data.records)) return data.records.length
  if (Array.isArray(data.rows)) return data.rows.length
  if (Array.isArray(data.items)) return data.items.length
  const metadata = isRecord(data.metadata) ? data.metadata : undefined
  const declared = metadata?.recordCount
  return typeof declared === 'number' ? declared : undefined
}

function sampleFields(data: unknown): readonly string[] {
  if (Array.isArray(data)) {
    const first: unknown = data[0]
    return isRecord(first) ? Object.keys(first).slice(0, 4) : []
  }
  if (!isRecord(data)) return []
  if (Array.isArray(data.records)) return sampleFields(data.records)
  if (Array.isArray(data.rows)) return sampleFields(data.rows)
  return Object.keys(data).filter(key => key !== 'metadata').slice(0, 4)
}

/**
 * 从检索路由或目录文档中提取候选业务数据文件路径。
 * @param resultText - 路由或目录文件的真实读取文本。
 * @returns 去重后的候选数据文件相对路径。
 */
export function routeCandidateFiles(resultText: string): readonly string[] {
  const content = readContent(resultText)
  const found = new Set<string>()
  const pattern = /(?:data|inputs|results)\/[\w\u4e00-\u9fff./-]+\.(?:json|csv|md)/gu
  for (const match of content.matchAll(pattern)) {
    const value = match[0]
    if (!value.includes('..')) found.add(value)
  }
  return [...found]
}

/**
 * 把真实文件读取结果转换为业务摘要，不展示原始文件读取标签与过长的正文。
 * @param resultText - 工具返回的真实文本。
 * @param info - 解析后的业务文件信息。
 * @param t - 文案翻译函数；省略时使用中文默认文案。
 * @returns 数据集条数与字段或口径文档摘要。
 */
export function summarizeFileRead(
  resultText: string, info: BusinessFileInfo, t: SessionPanelText = defaultSessionPanelText,
): string {
  if (info.kind === 'ontology') return t('evidence.file.summary.readOntology', { kindLabel: info.kindLabel })
  const data = parsedJson(resultText)
  if (data !== undefined) {
    const count = recordCount(data)
    const fields = sampleFields(data)
    const parts: string[] = []
    if (count !== undefined) parts.push(t('evidence.file.summary.records', { count: String(count) }))
    if (fields.length > 0) {
      const listed = fields.join(t('evidence.file.summary.fieldSeparator'))
      parts.push(t('evidence.file.summary.fields', { fields: `${listed}${fields.length === 4 ? '…' : ''}` }))
    }
    if (parts.length > 0) return parts.join(' · ')
  }
  return t('evidence.file.summary.readKind', { kindLabel: info.kindLabel })
}

/**
 * 列出已登记业务数据集的文件名主键，供命令参数中的通配与脚本引用匹配。
 * @returns 数据集文件名主键列表。
 */
export function businessDataKeys(): readonly string[] {
  return DATASET_KEYS
}
