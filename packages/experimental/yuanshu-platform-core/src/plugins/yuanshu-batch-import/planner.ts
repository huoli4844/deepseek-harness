/** 根据工作表表头和已发布新增契约生成只读拆解候选。 */
import type { DynamicCreate } from '../yuanshu-equipment-intake/dynamic-catalog.ts'
import { suggestMapping, type ImportPlanCandidate, type ImportSheet } from '../../business-forms/batch-import.ts'

/** 一项候选保留宿主执行契约，客户端仅接收可理解的业务说明。 */
export interface PlannedAction {
  readonly action: DynamicCreate
  readonly candidate: ImportPlanCandidate
  readonly score: number
}

/** 扫描每张表前 15 行中的可能表头，选择匹配最充分的位置。 */
export function planImport(sheets: readonly ImportSheet[], actions: readonly DynamicCreate[], current: string): readonly PlannedAction[] {
  return actions.flatMap((action): PlannedAction[] => {
    if (action.pathParams?.length || action.fields.some(field => field.required && field.unsupported)) return []
    const fields = action.fields.filter(field => !field.unsupported)
    if (!fields.length) return []
    let best: PlannedAction | undefined
    for (const sheet of sheets) {
      for (let header = 0; header < Math.min(sheet.rows.length, 15); header++) {
        const columns = sheet.rows[header] ?? []
        const mapping = suggestMapping(fields, columns)
        const matched = fields.filter(field => (mapping[field.key] ?? -1) >= 0)
        // 单个通用列名不足以证明业务对象，避免把供应商编码列误当成供应商档案。
        if (matched.length < 2) continue
        const businessSignal = action.aliases.some(alias => alias.trim().length >= 2
          && columns.some(column => column.includes(alias)))
        if (!businessSignal && action.operationId !== current) continue
        const missing = fields.filter(field => field.required && (mapping[field.key] ?? -1) < 0)
        const references = fields.filter(field => /(?:_id|_code)$/u.test(field.key)
          && /项目|供应商|客户|部门|project|supplier|customer|department/iu.test(`${field.key} ${field.label}`))
        const score = matched.length * 2 + matched.filter(field => field.required).length * 3 - missing.length * 2
        const candidate = { title: action.title, sheet: sheet.name, header: header + 1,
          matched: matched.map(field => field.label), missing: missing.map(field => field.label),
          references: references.map(field => field.label),
          current: action.operationId === current }
        if (!best || score > best.score) best = { action, candidate, score }
      }
    }
    return best ? [best] : []
  }).sort((left, right) => Number(right.candidate.current) - Number(left.candidate.current)
    || right.score - left.score || left.candidate.title.localeCompare(right.candidate.title, 'zh-CN')).slice(0, 16)
}
