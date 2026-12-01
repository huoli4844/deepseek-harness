/** 批量导入领域类型与纯校验；只处理独立副本，不依赖磁盘、网络或界面。 */
import batchTemplate from './templates/batch-import.v1.json' with { type: 'json' }
import type { DynamicField } from './dynamic-record.ts'
import { dynamicPayload, dynamicPrefill } from './dynamic-record.ts'
import { field } from './model.ts'

/** 来源列以位置区分重名列，不将单元格文本当作指令。 */
export interface ImportSheet {
  readonly name: string
  readonly rows: readonly (readonly string[])[]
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
  readonly receipt?: string
  readonly error?: string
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
  readonly counts: Readonly<Record<ImportRowState, number>>
  readonly lastSuccess: number
  readonly dismissed: boolean
  readonly error?: string
}
/** 本地校验错误只暴露稳定代码。 */
export class ImportError extends Error {
  constructor(readonly status: number, readonly key: string) { super(key) }
}
/** 以字段说明与表头唯一匹配给出建议，歧义时留空。 */
export function suggestMapping(fields: readonly DynamicField[], columns: readonly string[]): Record<string, number> {
  const normalize = (value: string) => value.normalize('NFKC').replace(/[\s_*（）()：:]/gu, '').toLowerCase()
  return Object.fromEntries(fields.map((def) => {
    const matches = columns.flatMap((column, index) =>
      [def.key, def.label].some(name => normalize(name) === normalize(column)) ? [index] : [])
    return [def.key, matches.length === 1 ? matches[0] ?? -1 : -1]
  }))
}
/** 只转换选中来源列与失败行编辑值，不修改来源单元格。 */
export function importContent(view: Pick<ImportView, 'fields' | 'mapping'>, row: ImportRow): Record<string, string> {
  const values = Object.fromEntries(view.fields.map(def => [def.key, row.cells[view.mapping[def.key] ?? -1] ?? '']))
  return dynamicPrefill(view.fields, { ...values, ...row.overrides })
}
/** 对全部待处理副本预检；重复整行由本人处理，绝不自动覆盖后台记录。 */
export function importProblems(view: Pick<ImportView, 'fields' | 'mapping'>, rows: readonly ImportRow[]) {
  const seen = new Map<string, string>()
  const problems = new Map<string, readonly string[]>()
  for (const row of rows) {
    if (row.state === 'uncertain' || row.state === 'sending') continue
    const { invalid, payload } = dynamicPayload(view.fields, importContent(view, row))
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
    ImportTable: { fields: view.fields, mapping: view.mapping, headerRows: batchTemplate.headerRows,
      actions: batchTemplate.actions },
  } }] }, beginRendering: { surfaceId: view.id, root: 'root' } }
}
