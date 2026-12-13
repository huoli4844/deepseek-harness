/** 有界只读表格解析；仅接收字节副本，无源路径和任何文件写入依赖。 */
import * as XLSX from 'xlsx'
import { field } from '../../business-forms/model.ts'
import { unzipSync } from 'fflate'
import { ImportError, type ImportMerge, type ImportSheet } from '../../business-forms/batch-import.ts'

/** 解析 XLSX/XLS/UTF-8 CSV，不执行公式、宏或外部链接；限定大小和行列。 */
export function parseImportFile(bytes: Uint8Array, name: string, allowCachedFormulas = false): readonly ImportSheet[] {
  if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new ImportError(413, 'large')
  const extension = name.toLowerCase().split('.').at(-1)
  if (!['xlsx', 'xls', 'csv'].includes(extension ?? '')) throw new ImportError(422, 'format')
  if (extension === 'xlsx') {
    if (bytes[0] !== 80 || bytes[1] !== 75) throw new ImportError(422, 'format')
    let size = 0, count = 0
    unzipSync(bytes, { filter: (entry) => {
      size += entry.originalSize; count++
      if (size > 32 * 1024 * 1024 || count > 2000) throw new ImportError(413, 'large')
      if (/vbaProject|externalLinks|embeddings/iu.test(entry.name)) throw new ImportError(422, 'formula')
      return false
    } })
  }
  if (extension === 'xls' && !(bytes[0] === 0xd0 && bytes[1] === 0xcf)) throw new ImportError(422, 'format')
  const text = extension === 'csv' ? new TextDecoder('utf-8', { fatal: true }).decode(bytes) : undefined
  if (text?.includes('\0')) throw new ImportError(422, 'format')
  const book = XLSX.read(text ?? bytes, { type: text === undefined ? 'array' : 'string', raw: true,
    cellDates: false, cellFormula: true, bookVBA: true, sheetRows: 2002 })
  if (book.vbaraw || book.SheetNames.length > 20) throw new ImportError(422, 'format')
  const sheets = book.SheetNames.map((name): ImportSheet => {
    const sheet = book.Sheets[name]
    if (!sheet) throw new ImportError(422, 'format')
    const rawRange: unknown = sheet['!fullref'] ?? sheet['!ref']
    const range = XLSX.utils.decode_range(typeof rawRange === 'string' ? rawRange : 'A1')
    if (range.e.r >= 2001 || range.e.c >= 100) throw new ImportError(413, 'large')
    const formulaCells: string[] = []
    for (const [key, cell] of Object.entries(sheet)) {
      if (key.startsWith('!')) continue
      if (cell && typeof cell === 'object' && 'f' in cell) {
        const expression = field(cell, 'f'), cached = field(cell, 'v')
        if (!allowCachedFormulas || typeof expression !== 'string' || /\[[^\]]+\]/u.test(expression)
          || cached === undefined || cached === null || !['string', 'number', 'boolean'].includes(typeof cached)) {
          throw new ImportError(422, 'formula')
        }
        formulaCells.push(key)
      }
      if (cell && typeof cell === 'object' && 'l' in cell) throw new ImportError(422, 'formula')
    }
    const merges: ImportMerge[] = []
    const occupied = new Set<number>()
    for (const merge of sheet['!merges'] ?? []) {
      if (merge.s.r < 0 || merge.s.c < 0 || merge.e.r > range.e.r || merge.e.c > range.e.c
        || merge.s.r > merge.e.r || merge.s.c > merge.e.c) throw new ImportError(422, 'format')
      for (let row = merge.s.r; row <= merge.e.r; row++) {
        for (let column = merge.s.c; column <= merge.e.c; column++) {
          const index = row * (range.e.c + 1) + column
          if (occupied.has(index)) throw new ImportError(422, 'format')
          occupied.add(index)
          const covered = field(sheet[XLSX.utils.encode_cell({ r: row, c: column })], 'v')
          if ((row !== merge.s.r || column !== merge.s.c) && covered !== undefined && covered !== null && covered !== '') {
            throw new ImportError(422, 'format')
          }
        }
      }
      merges.push({ firstRow: merge.s.r, lastRow: merge.e.r, firstColumn: merge.s.c, lastColumn: merge.e.c })
    }
    const rows: string[][] = []
    for (let row = 0; row <= range.e.r; row++) {
      const values: string[] = []
      for (let column = 0; column <= range.e.c; column++) {
        const cell: unknown = sheet[XLSX.utils.encode_cell({ r: row, c: column })]
        if (field(cell, 't') === 'e') throw new ImportError(422, 'format')
        const raw = field(cell, 'v'), formatted = field(cell, 'w')
        if (typeof raw === 'number' && Number.isInteger(raw) && !Number.isSafeInteger(raw)) throw new ImportError(422, 'format')
        const value = typeof formatted === 'string' ? formatted : typeof raw === 'string' ? raw
          : typeof raw === 'number' || typeof raw === 'boolean' ? String(raw) : ''
        if (value.length > 8000) throw new ImportError(413, 'large')
        values.push(value)
      }
      rows.push(values)
    }
    return { name, rows, merges, formulaCells }
  })
  if (!sheets.some(sheet => sheet.rows.length > 1)) throw new ImportError(422, 'empty')
  return sheets
}
