/** 物资差异明细投影：只从盘点单提取存在的单级差异字段，不生成逐行差异，也不依赖 React 或网络。 */
import type { MaterialRead } from './model.ts'
import { materialNumber, materialText } from './selectors.ts'
import { materialValue } from './presentation.ts'

/** 盘点单级差异字段的只读标签与值。 */
export interface MaterialDiffField { readonly label: string; readonly value: string }
/** 盘点单级差异字段摘要；字段未返回时不补零。 */
export interface MaterialDiffSummary {
  readonly id: string
  readonly title: string
  readonly fields: readonly MaterialDiffField[]
}
/** 差异明细页的只读投影；来源未就绪时不提供摘要，避免把受限或失败显示为空集合。 */
export interface MaterialDiffView {
  readonly state: 'loading' | 'ready' | 'denied' | 'failure'
  readonly rowCount: number
  readonly summaries: readonly MaterialDiffSummary[]
}

const DIFF_FIELDS = [
  { key: 'total_items', label: '盘点项数' },
  { key: 'matched_items', label: '一致项数' },
  { key: 'diff_items', label: '差异项数' },
  { key: 'diff_rate', label: '差异率' },
] as const

function fieldText(value: unknown): string | undefined {
  const text = materialText(value)
  if (text === '') return undefined
  const number = materialNumber(value)
  return number === undefined ? text : materialValue(number)
}

/**
 * 从盘点单数据中提取盘点单级差异字段，仅保留接口实际返回的字段。
 * @param read - 盘点单数据来源。
 * @returns 数据状态、盘点单数量与含差异字段的盘点单摘要。
 */
export function materialDiffView(read: MaterialRead | undefined): MaterialDiffView {
  const state = read?.state ?? 'loading'
  if (read?.state !== 'ready') return { state, rowCount: 0, summaries: [] }
  const summaries: MaterialDiffSummary[] = []
  read.rows.forEach((row, index) => {
    const fields = DIFF_FIELDS.flatMap(({ key, label }) => {
      if (!Object.hasOwn(row, key)) return []
      const value = fieldText(row[key])
      return value === undefined ? [] : [{ label, value }]
    })
    if (fields.length === 0) return
    const id = materialText(row.id) || String(index)
    const code = materialText(row.code) || `盘点单 #${id}`
    summaries.push({ id, title: code, fields })
  })
  return { state, rowCount: read.rows.length, summaries }
}
