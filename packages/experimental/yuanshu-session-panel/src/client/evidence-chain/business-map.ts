/** 业务资料映射：把航宇工作区的真实文件读取转换为业务数据集、口径规则与可读摘要。 */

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

const DATASET_TITLES: Readonly<Record<string, string>> = {
  annual: '年度目标数据集',
  factories: '工厂数据集',
  orders: '订单数据集',
  workOrders: '工单数据集',
  equipment: '关键设备摘要',
  people: '人员数据集',
  cases: '异常案例数据集',
  'executive-plants': '经营指标数据集',
  'executive-decisions': '经营决策事项',
  'executive-metadata': '经营统计口径',
  'factory-profiles': '工厂当班画像',
  'cross-factory-transfers': '跨厂交接数据集',
  'equipment-machines': '设备状态数据集',
  'equipment-tasks': '设备排期数据集',
  'equipment-maintenance': '设备检修数据集',
  'energy-baseline': '能耗基线数据集',
  'energy-structure': '能耗结构数据集',
  'energy-equipment': '耗能设备数据集',
  'energy-tariff': '分时电价数据集',
  'energy-anomalies': '能耗异常数据集',
  'energy-measures': '节能措施数据集',
  'energy-targets': '能耗目标数据集',
  'energy-metering': '能源计量数据集',
  'agent-agents': '智能体台账',
  'agent-flows': '智能体处置流程',
  'agent-reviews': '人工审核事项',
  'agent-signals': '智能体信号流',
  'agent-resources': '智能体资源档案',
  'agent-history': '智能体消息历史',
  'agent-cadence': '智能体刷新周期',
  'agent-systems': '系统接入台账',
  'agent-asOf': '智能体基准时点',
  'agent-clockAt': '智能体基准时间',
  'agent-interval': '消息流间隔',
  'business-personal-events': '经营关注事件',
  'order-cost-templates': '订单成本模板',
  synchronization: '数据同步状态',
  'legacy-spatial-scenario': '早期空间场景',
  'legacy-cost-orders': '旧成本订单',
  'legacy-cost-products': '旧成本产品',
  'legacy-cost-steps': '旧成本工序',
  'legacy-cost-global': '旧成本全局参数',
  'legacy-cost-regions': '旧成本区域',
  'legacy-cost-regional': '旧成本区域参数',
  'legacy-cost-params': '旧成本参数定义',
  'legacy-cost-scenarios': '旧成本情景',
  'legacy-cost-customers': '旧成本客户',
  'legacy-cost-plants': '旧成本工厂',
  'legacy-cost-materials': '旧成本材料',
  'legacy-cost-items': '旧成本科目',
  'legacy-cost-stages': '旧成本阶段',
  'legacy-cost-plant_specific': '旧成本工厂参数',
  'legacy-cost-region': '旧成本区域基准',
  'dispatch-conns': '智能调度画布',
  'dispatch-sim_events': '智能调度事件',
  'dispatch-ambient': '智能调度背景',
  'dispatch-ai_seed': '智能调度样例',
}

const RULE_DOCS: Readonly<Record<string, string>> = {
  '数据字典与关联.md': '数据字典与关联口径',
  '成本归集与核算口径.md': '成本归集与核算口径',
  '能耗分析口径.md': '能耗分析口径',
}

const DATASET_KEYS = Object.keys(DATASET_TITLES)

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
 * @returns 业务数据集或业务口径信息；跳过文件返回 undefined。
 */
export function resolveBusinessFile(path: string): BusinessFileInfo | undefined {
  if (path.trim() === '') return undefined
  const normalized = path.replace(/\\/gu, '/')
  const name = baseName(normalized)
  if (SKIP_FILES.has(name) || inDirectory(normalized, 'indexes') || normalized.includes('/node_modules/')
    || normalized.includes('/.dsh-created-plugins/')) return undefined
  if (name in RULE_DOCS) {
    return {
      id: `rule:${name}`, kind: 'ontology', kindLabel: '业务口径', glyph: '规',
      title: RULE_DOCS[name] ?? name, displayPath: relativeDisplay(normalized),
    }
  }
  if (inDirectory(normalized, 'sources')) {
    return {
      id: `rule:${baseWithoutExt(normalized)}`, kind: 'ontology', kindLabel: '业务规则', glyph: '则',
      title: `计算规则 · ${baseName(normalized)}`, displayPath: relativeDisplay(normalized),
    }
  }
  if (inDirectory(normalized, 'inputs')) {
    return {
      id: `input:${relativeDisplay(normalized)}`, kind: 'dataset', kindLabel: '输入资料', glyph: '入',
      title: `输入资料 · ${baseName(normalized)}`, displayPath: relativeDisplay(normalized),
    }
  }
  if (inDirectory(normalized, 'results')) {
    return {
      id: `result:${relativeDisplay(normalized)}`, kind: 'dataset', kindLabel: '候选结果', glyph: '果',
      title: `分析结果 · ${baseName(normalized)}`, displayPath: relativeDisplay(normalized),
    }
  }
  if (inDirectory(normalized, 'data')) {
    const key = baseWithoutExt(normalized)
    return {
      id: `dataset:${key}`, kind: 'dataset', kindLabel: '数据集', glyph: '数',
      title: DATASET_TITLES[key] ?? `业务数据集 · ${key}`, displayPath: relativeDisplay(normalized),
    }
  }
  if (name.endsWith('.md')) {
    return {
      id: `rule:${baseWithoutExt(normalized)}`, kind: 'ontology', kindLabel: '业务口径', glyph: '规',
      title: `业务口径 · ${baseWithoutExt(normalized)}`, displayPath: relativeDisplay(normalized),
    }
  }
  if (name.endsWith('.json') || name.endsWith('.csv') || name.endsWith('.jsonl')) {
    return {
      id: `dataset:${relativeDisplay(normalized)}`, kind: 'dataset', kindLabel: '数据集', glyph: '数',
      title: `业务数据集 · ${baseWithoutExt(normalized)}`, displayPath: relativeDisplay(normalized),
    }
  }
  return {
    id: `doc:${relativeDisplay(normalized)}`, kind: 'dataset', kindLabel: '资料', glyph: '文',
    title: `业务资料 · ${name}`, displayPath: relativeDisplay(normalized),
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
 * @returns 数据集条数与字段或口径文档摘要。
 */
export function summarizeFileRead(resultText: string, info: BusinessFileInfo): string {
  if (info.kind === 'ontology') return `已读取${info.kindLabel}文档`
  const data = parsedJson(resultText)
  if (data !== undefined) {
    const count = recordCount(data)
    const fields = sampleFields(data)
    const parts: string[] = []
    if (count !== undefined) parts.push(`${String(count)} 条记录`)
    if (fields.length > 0) parts.push(`字段 ${fields.join('、')}${fields.length === 4 ? '…' : ''}`)
    if (parts.length > 0) return parts.join(' · ')
  }
  return `已读取${info.kindLabel}`
}

/**
 * 列出已登记业务数据集的文件名主键，供命令参数中的通配与脚本引用匹配。
 * @returns 数据集文件名主键列表。
 */
export function businessDataKeys(): readonly string[] {
  return DATASET_KEYS
}
