/** 批量导入领域类型与纯校验；只处理独立副本，不依赖磁盘、网络或界面。 */
import batchTemplate from './templates/batch-import.v1.json' with { type: 'json' }
import type { DynamicField } from './dynamic-record.ts'
import { dynamicPayload, dynamicPrefill } from './dynamic-record.ts'
import { field } from './model.ts'

/** 合并范围使用零起始的工作表行列位置。 */
export interface ImportMerge {
  readonly firstRow: number
  readonly lastRow: number
  readonly firstColumn: number
  readonly lastColumn: number
}
/** 来源工作表保留原始单元格与合并范围，以位置区分重名列。 */
export interface ImportSheet {
  readonly name: string
  readonly rows: readonly (readonly string[])[]
  readonly merges?: readonly ImportMerge[]
  readonly formulaCells?: readonly string[]
}
/** 逐行状态；sending 在重启时必须转为 uncertain。 */
export type ImportRowState = 'pending' | 'success' | 'failed' | 'uncertain' | 'sending'
/** 源行保留定位；修改仅进入 override。 */
export interface ImportRow {
  readonly id: string
  readonly sourceRow: number
  readonly cells: readonly string[]
  readonly overrides: Readonly<Record<string, string>>
  readonly state: ImportRowState
  readonly included?: boolean
  readonly receipt?: string
  readonly error?: string
}
/** 多步骤导入仅展示授权动作的标题与真实进度，不暴露执行地址。 */
export interface ImportStepView {
  readonly title: string
  readonly total: number
  readonly selected: number
  readonly success: number
  readonly failed: number
  readonly uncertain: number
}
/** 工作台从已授权新增能力与源文件表头生成的只读候选。 */
export interface ImportPlanCandidate {
  readonly title: string
  readonly sheet: string
  readonly header: number
  readonly matched: readonly string[]
  readonly missing: readonly string[]
  readonly references: readonly string[]
  readonly current: boolean
}
/** 仅向当前账号暴露字段与副本；实际执行地址不传给浏览器。 */
export interface ImportView {
  readonly id: string
  readonly title: string
  readonly fileName: string
  readonly sheets: readonly string[]
  readonly sheet: number
  readonly header: number
  readonly columns: readonly string[]
  readonly fields: readonly DynamicField[]
  readonly mapping: Readonly<Record<string, number>>
  readonly revision: number
  readonly running: boolean
  readonly rows: readonly ImportRow[]
  readonly total: number
  readonly selected?: number
  readonly formulaCount?: number
  readonly groupColumn?: number
  readonly counts: Readonly<Record<ImportRowState, number>>
  readonly lastSuccess: number
  readonly dismissed: boolean
  readonly error?: string
  readonly steps?: readonly ImportStepView[]
  readonly activeStep?: number
  readonly plan?: readonly ImportPlanCandidate[]
}
/** 本地校验错误只暴露稳定代码。 */
export class ImportError extends Error {
  constructor(readonly status: number, readonly key: string) { super(key) }
}
const mappingConcepts: Readonly<Record<string, readonly string[]>> = {
  identifier: ['code', '编码', '编号', '代码', 'number', 'no', 'id'],
  name: ['name', '名称', '名字'],
  type: ['type', '类型'],
  category: ['category', '类别', '分类', '品类', '行业大类', '行业类别'],
  address: ['address', '地址'],
  contact: ['contact', '联系人'],
  phone: ['phone', '电话', '手机'],
  email: ['email', '邮箱', '电子邮件'],
}

function normalizedName(value: string): string {
  return value.normalize('NFKC').replace(/[\s_*（）()：:·-]/gu, '').toLowerCase()
}

function concepts(value: string): readonly string[] {
  const normalized = normalizedName(value)
  return Object.entries(mappingConcepts).flatMap(([concept, words]) => words.some((word) => {
    const term = normalizedName(word)
    return /^[a-z]+$/u.test(term) ? new RegExp(`(?:^|[^a-z])${term}(?:$|[^a-z])`, 'u').test(normalized) : normalized.includes(term)
  }) ? [concept] : [])
}

/** 以字段名称和通用业务同义词匹配表头；来源列或字段有歧义时留空。 */
export function suggestMapping(fields: readonly DynamicField[], columns: readonly string[]): Record<string, number> {
  const mapping = Object.fromEntries(fields.map(def => [def.key, -1]))
  const used = new Set<number>()
  const candidates = fields.flatMap((def) => {
    const labels = [def.key, def.label, def.description ?? '']
    return columns.flatMap((column, index) => {
      if (columns.filter(candidate => normalizedName(candidate) === normalizedName(column)).length > 1) return []
      const exact = labels.some(label => normalizedName(label) === normalizedName(column))
      if (exact) return [{ key: def.key, index, score: 100 }]
      const fieldConcepts = new Set(labels.flatMap(concepts)), columnConcepts = concepts(column)
      const overlap = columnConcepts.filter(concept => fieldConcepts.has(concept)).length
      return overlap ? [{ key: def.key, index, score: overlap * 10 + (fieldConcepts.size === 1 ? 2 : 0) }] : []
    })
  }).sort((left, right) => right.score - left.score || left.key.localeCompare(right.key) || left.index - right.index)
  const selected = new Set<string>()
  for (const candidate of candidates) {
    if (selected.has(candidate.key) || used.has(candidate.index)) continue
    const tiedField = candidates.some(other => other.key === candidate.key
      && other.index !== candidate.index && !used.has(other.index) && other.score === candidate.score)
    const tiedColumn = candidates.some(other => other.index === candidate.index
      && other.key !== candidate.key && !selected.has(other.key) && other.score === candidate.score)
    if (tiedField || tiedColumn) continue
    mapping[candidate.key] = candidate.index
    selected.add(candidate.key)
    used.add(candidate.index)
  }
  return mapping
}

/** 合并模型建议时保留确定的自动匹配，并阻止不同目标字段复用同一来源列。 */
export function mergeMappingSuggestions(fields: readonly DynamicField[], columns: readonly string[], raw: unknown): Record<string, number> {
  const suggestions = parseMapping(fields, columns, raw)
  const mapping = suggestMapping(fields, columns)
  const used = new Set(Object.values(mapping).filter(index => index >= 0))
  for (const def of fields) {
    if ((mapping[def.key] ?? -1) >= 0) continue
    const index = suggestions[def.key] ?? -1
    if (index >= 0 && !used.has(index)) { mapping[def.key] = index; used.add(index) }
  }
  return mapping
}
/** 只转换选中来源列与失败行编辑值，不修改来源单元格。 */
export function importContent(view: Pick<ImportView, 'fields' | 'mapping'>, row: ImportRow): Record<string, string> {
  const values = Object.fromEntries(view.fields.map(def => [def.key, row.cells[view.mapping[def.key] ?? -1] ?? '']))
  return dynamicPrefill(view.fields, { ...values, ...row.overrides })
}
/** 仅在真实合并范围内补齐共享信息；普通空白和源单元格均保持原样。 */
export function importMergedCells(sheet: ImportSheet, rowIndex: number): readonly string[] {
  const source = sheet.rows[rowIndex] ?? []
  const cells = [...source]
  for (const merge of sheet.merges ?? []) {
    if (rowIndex < merge.firstRow || rowIndex > merge.lastRow) continue
    const value = sheet.rows[merge.firstRow]?.[merge.firstColumn] ?? ''
    if (!value) continue
    for (let column = merge.firstColumn; column <= merge.lastColumn; column++) {
      if (!cells[column]) cells[column] = value
    }
  }
  return cells
}
/** 本人选择稳定来源列后按其原值分组，保留每组第一条供主记录导入。 */
export function groupImportRows(rows: readonly ImportRow[], column: number): readonly ImportRow[] {
  if (!Number.isInteger(column) || column < 0 || rows.some(row => column >= row.cells.length)) {
    throw new ImportError(422, 'group')
  }
  const seen = new Set<string>()
  return rows.map((row) => {
    const value = row.cells[column]?.trim() ?? ''
    if (!value) return { ...row, included: row.included !== false }
    const included = !seen.has(value)
    seen.add(value)
    return { ...row, included }
  })
}
/** 对全部待处理副本预检；重复整行由本人处理，绝不自动覆盖后台记录。 */
export function importProblems(view: Pick<ImportView, 'fields' | 'mapping'> & Partial<Pick<ImportView, 'groupColumn'>>,
  rows: readonly ImportRow[]) {
  const seen = new Map<string, string>()
  const grouped = new Map<string, string>()
  const problems = new Map<string, readonly string[]>()
  for (const row of rows) {
    if (row.included === false || row.state === 'success' || row.state === 'uncertain' || row.state === 'sending') continue
    const { invalid, payload } = dynamicPayload(view.fields, importContent(view, row))
    if (view.groupColumn !== undefined) {
      const groupValue = row.cells[view.groupColumn]?.trim()
      if (!groupValue) invalid.push('group')
      else {
        const priorGroup = grouped.get(groupValue)
        if (priorGroup) {
          invalid.push('groupDuplicate')
          problems.set(priorGroup, [...(problems.get(priorGroup) ?? []), 'groupDuplicate'])
        } else grouped.set(groupValue, row.id)
      }
    }
    const keys = Object.keys(payload).sort()
    const fingerprint = JSON.stringify(keys.map(key => [key, payload[key]]))
    if (!keys.length) invalid.push('empty')
    const prior = seen.get(fingerprint)
    if (prior) { invalid.push('duplicate'); problems.set(prior, [...(problems.get(prior) ?? []), 'duplicate']) }
    else seen.set(fingerprint, row.id)
    if (invalid.length) problems.set(row.id, invalid)
  }
  return problems
}
/** 映射只能指向已有列；未知字段、非整数与越界下标被拒绝。 */
export function parseMapping(fields: readonly DynamicField[], columns: readonly string[], raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some(key => !fields.some(def => def.key === key))) {
    throw new ImportError(400, 'mapping')
  }
  return Object.fromEntries(fields.map((def) => {
    const index = field(raw, def.key) ?? -1
    if (typeof index !== 'number' || !Number.isInteger(index) || index < -1 || index >= columns.length) throw new ImportError(400, 'mapping')
    return [def.key, index]
  }))
}
/** A2UI 命名表格组件的受控配置；浏览器只接受相同固定动作。 */
export function importSurface(view: ImportView) {
  return { surfaceUpdate: { surfaceId: view.id, components: [{ id: 'root', component: {
    ImportTable: { fields: view.fields, mapping: view.mapping, steps: view.steps, activeStep: view.activeStep,
      headerRows: batchTemplate.headerRows,
      actions: batchTemplate.actions },
  } }] }, beginRendering: { surfaceId: view.id, root: 'root' } }
}
