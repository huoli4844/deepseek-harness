/** 将阅读接口的正文按位置分段，只向 OWL 写入定位及内容摘要。 */
import { fetchDocumentDetail, request } from '../../source.ts'
import type { Binding } from './operations.ts'

export const versionsOperation = 'getApiV1AppsShaoshiControlledDocumentsIdVersions'

export function readingParagraphs(data: unknown) {
  const rows: { path: string; text: string }[] = []
  function walk(value: unknown, path: string, isText: boolean) {
    if (typeof value === 'string' && isText) {
      value.split(/\r?\n/u).forEach((line, index) => {
        if (line.trim()) rows.push({ path: path + '#' + String(index + 1), text: line })
      })
    } else if (Array.isArray(value)) {
      value.forEach((v: unknown, i) => { walk(v, path + '/' + String(i), isText) })
    } else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        walk(child, path + '/' + key.replaceAll('~', '~0').replaceAll('/', '~1'),
          /^(?:text|content|markdown|paragraphs|body|full_text|chunk_text|content_text|original_text)$/iu.test(key))
      }
    }
  }
  walk(data, '', true)
  return rows
}

export async function readClauses(id: string, signal: AbortSignal) {
  if (!/^[A-Za-z0-9_-]+$/u.test(id)) throw new Error('document')
  const tenant = localStorage.getItem('yuanshu-active-tenant') ?? ''
  const [doc, reading] = await Promise.all([fetchDocumentDetail(id, signal), request(`documents/${encodeURIComponent(id)}/reading`, signal)])
  if (doc.id !== id || tenant !== (localStorage.getItem('yuanshu-active-tenant') ?? '')) throw new Error('document')
  return { rows: readingParagraphs(reading), updatedAt: doc.updatedAt, tenant }
}

export async function digest(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('')
}

export async function verifyClause(id: string, clause: NonNullable<Binding['clause']>, signal: AbortSignal) {
  if ((localStorage.getItem('yuanshu-active-tenant') ?? '') !== clause.tenant) return 'tenantChanged'
  const reading = await readClauses(id, signal)
  if (!reading.rows.length) return 'noText'
  const row = reading.rows.find(item => item.path === clause.path)
  if (!row || await digest(row.text) !== clause.hash) return 'clauseChanged'
  if (!reading.updatedAt || !clause.updatedAt) return 'versionUnknown'
  return reading.updatedAt === clause.updatedAt ? 'clauseOk' : 'revisionChanged'
}

/** 使用员工临时指定的业务 ID 读取契约声明的返回字段。 */
export async function sampleVersions(id: string, field: string, signal: AbortSignal) {
  if (!/^[1-9]\d*$/u.test(id) || !['total', 'items'].includes(field)) throw new Error('invalid')
  const data = await request(`controlled-documents/${id}/versions`, signal)
  if (!data || typeof data !== 'object') throw new Error('schema')
  const { total, items } = data as Record<string, unknown>
  if (!Array.isArray(items) || typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0) throw new Error('schema')
  return field === 'total' ? String(total) : JSON.stringify(items, null, 2)
}

/** 区分权限、来源已失效和响应不符合契约。 */
export function lookupMessage(error: unknown) {
  const status: unknown = error && typeof error === 'object' ? Reflect.get(error, 'status') : undefined
  if (status === 401 || status === 403) return 'owlEdit.accessDenied'
  if (status === 404) return 'owlEdit.sourceMissing'
  return error instanceof Error && error.message === 'schema' ? 'owlEdit.invalidSchema' : 'owlEdit.lookupFailed'
}
