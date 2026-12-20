/** 使用随包 Swagger 快照匹配只读操作，知识文件通过员工资料库代理核对。 */
import { formContract } from './form-source.ts'
import operations from './read-operations.json'
import type { Binding } from './operations.ts'
import { fetchDocumentDetail } from '../../source.ts'
import { translateOntologyText } from '../ontology-i18n.ts'

import { verifyClause } from './evidence-source.ts'

export function matchOperations(keyword: string) {
  const query = keyword.trim().toLowerCase()
  if (query.length < 2) return []
  const pairs = new Set(Array.from({ length: query.length - 1 }, (_, i) => query.slice(i, i + 2)))
  return operations.map(([id = '', rawTitle = '']) => {
    const title = translateOntologyText(rawTitle)
    const value = title.toLowerCase()
    const score = value.includes(query) || id.toLowerCase().includes(query) ? query.length + 1
      : [...pairs].filter(pair => value.includes(pair)).length
    return { id, title, score }
  }).filter(op => op.score > 0).sort((a, b) => b.score - a.score).slice(0, 6)
}

export async function checkReference(binding: Binding, signal: AbortSignal) {
  const ref = binding.reference.trim()
  if (binding.source === 'form') return formContract(ref)?.fields.includes(binding.resultField ?? '') ? 'formFound' : 'formMissing'
  if (binding.source === 'api' && binding.intent === 'generate') {
    return ref.startsWith('post') && formContract(ref) ? 'generationFound' : 'apiMissing'
  }
  if (binding.source === 'api') return operations.some(([id]) => id === ref) ? 'apiFound' : 'apiMissing'
  if (binding.clause) return verifyClause(ref, binding.clause, signal)
  const doc = await fetchDocumentDetail(ref, signal)
  return doc.id === ref ? 'docFound' : 'docMissing'
}
