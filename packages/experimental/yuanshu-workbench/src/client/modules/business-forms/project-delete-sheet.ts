/** 删除清单按编码匹配本次预览，仅返回供人工复核的勾选项。 */
import type { RecordChangeDraft } from '../../../business-forms/record-change.ts'
import type { WorkbenchT } from '../../app/page-api.ts'

type Rows = NonNullable<RecordChangeDraft['rows']>

export async function exportDeleteSheet(rows: Rows, eligible: ReadonlySet<string>, t: WorkbenchT) {
  const { utils, writeFile } = await import('xlsx')
  const headers = [t('batchDelete.code'), t('batchDelete.name'), 'ID', t('batchDelete.impact'), t('batchDelete.eligible')]
  const sheet = utils.aoa_to_sheet([headers, ...rows.map(row => [row.projectCode, row.projectName, row.projectId,
    row.impact?.join('\n'), eligible.has(row.id)])])
  sheet['!cols'] = [30, 36, 20, 65, 18].map(wch => ({ wch }))
  const book = utils.book_new()
  utils.book_append_sheet(book, sheet, t('batchDelete.import'))
  writeFile(book, t('batchDelete.export') + '.xlsx')
}

export async function matchDeleteSheet(file: File, available: Rows, t: WorkbenchT) {
  const { read, utils } = await import('xlsx')
  const book = read(await file.arrayBuffer(), { type: 'array' })
  const sheet = book.Sheets[book.SheetNames[0] ?? '']
  if (!sheet || book.SheetNames.length !== 1) throw new Error(t('batchDelete.invalid'))
  const lines = utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, blankrows: false })
  const aliases = new Set(['项目编码', '编码', 'project code', 'project_code', 'code'])
  const columns = lines.map(line => line.flatMap((value, index) => aliases.has(value.trim().toLowerCase()) ? [index] : []))
  const header = columns.findIndex(indices => indices.length > 0)
  const index = columns[header]?.[0] ?? 0
  if ((header < 0 && lines.some(line => line.length !== 1)) || (columns[header]?.length ?? 0) > 1)
    throw new Error(t('batchDelete.invalid'))
  const byCode = new Map(available.map(row => [row.projectCode, row.id]))
  const selected = new Set<string>()
  for (const line of lines.slice(header + 1)) {
    const code = (line[index] ?? '').trim()
    if (!code) throw new Error(t('batchDelete.invalid'))
    const id = byCode.get(code)
    if (!id || selected.has(id)) throw new Error(t('batchDelete.unavailable', { code }))
    selected.add(id)
  }
  if (!selected.size) throw new Error(t('batchDelete.invalid'))
  return [...selected]
}
