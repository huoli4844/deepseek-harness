/** 按参数名称检索操作和表单字段，输入优先读取，输出优先生成。 */
import labels from './field-labels.json'
import { forms } from './form-source.ts'
import { matchOperations } from './match-source.ts'
import type { Binding } from './operations.ts'
import type { Direction } from './parameter-links.ts'

export type Candidate = Pick<Binding, 'source' | 'reference' | 'intent' | 'resultField'> & { title: string; score: number }
export function candidateKey(row: Candidate) {
  return JSON.stringify([row.source, row.reference, row.intent, row.resultField])
}

export function catalogCandidates(keyword: string, direction: Direction): Candidate[] {
  const query = keyword.trim().toLowerCase()
  if (!query) return []
  const titles: Readonly<Record<string, string | undefined>> = labels
  const rows: Candidate[] = matchOperations(query).map(op => ({
    source: 'api', reference: op.id, title: op.title, score: op.score, intent: direction === 'input' ? 'exists' : undefined,
  }))
  const pairs = new Set(Array.from({ length: query.length - 1 }, (_, index) => query.slice(index, index + 2)))
  for (const [id, form] of Object.entries(forms)) {
    if (!form) continue
    const score = form.name.includes(query) ? query.length + 1 : [...pairs].filter(pair => form.name.includes(pair)).length
    if (direction === 'output' && score && id.startsWith('post') && /创建|新增|登记|生成|提交|新建/u.test(form.name)) {
      rows.push({ source: 'api', reference: id, intent: 'generate', title: form.name, score: score + 1 })
    }
    for (const field of form.fields) {
      const label = titles[field]
      const partial = query.includes(field.toLowerCase()) || (label && query.includes(label))
      const fieldMatch = query === field.toLowerCase() || (score > 0 && partial)
        || (label && query === label)
      if (!fieldMatch) continue
      rows.push({ source: 'form', reference: id, resultField: field, title: form.name,
        score: score + (label?.length ?? field.length) })
    }
  }
  return rows.sort((a, b) => b.score - a.score).slice(0, 8)
}
