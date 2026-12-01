/** 证明源文件字节完全不变，并验证表格安全解析、映射与全量预检。 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { parseImportFile } from '../src/plugins/yuanshu-batch-import/file.ts'
import { importContent, importProblems, parseMapping, suggestMapping, type ImportRow } from '../src/business-forms/batch-import.ts'
import type { DynamicField } from '../src/business-forms/dynamic-record.ts'

const fields: readonly DynamicField[] = [
  { key: 'code', label: '客户编码', type: 'string', required: true },
  { key: 'name', label: '客户名称', type: 'string', required: true },
  { key: 'status', label: '状态', type: 'integer', required: false, options: [{ value: '1', label: '有效' }, { value: '0', label: '停用' }] },
]
const row = (id: string, cells: readonly string[]): ImportRow => ({ id, sourceRow: Number(id), cells, state: 'pending', overrides: {} })

it('读取磁盘原件后只处理字节副本，映射、修正和移除成功副本后原件逐字节不变', async () => {
  const root = await mkdtemp(join(tmpdir(), 'batch-source-'))
  try {
    const path = join(root, '原始数据.csv'), original = Buffer.from('客户编码,客户名称,状态\n001,甲客户,有效\n002,乙客户,停用\n')
    await writeFile(path, original)
    const bytes = await readFile(path), before = Buffer.from(bytes)
    const sheets = parseImportFile(bytes, '原始数据.csv')
    const columns = sheets[0]?.rows[0] ?? [], mapping = suggestMapping(fields, columns)
    const value = row('2', sheets[0]?.rows[1] ?? [])
    expect(importContent({ fields, mapping }, value)).toEqual({ code: '001', name: '甲客户', status: '1' })
    const corrected = { ...value, overrides: { name: '修正后的客户' } }
    expect(importContent({ fields, mapping }, corrected).name).toBe('修正后的客户')
    expect(bytes).toEqual(before)
    expect(await readFile(path)).toEqual(original)
    expect(sheets[0]?.rows[1]?.[1]).toBe('甲客户')
  } finally { await rm(root, { recursive: true, force: true }) }
})

it('多个工作表、前导零文本及重复表头保留，不唯一的字段映射留空', () => {
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['客户编码', '客户名称', '客户名称'], ['0001', '甲', '乙']]), '资料一')
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['编号'], ['0002']]), '资料二')
  const output: unknown = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })
  if (!(output instanceof Uint8Array)) throw new Error('Invalid test workbook')
  const sheets = parseImportFile(output, '资料.xlsx')
  expect(sheets).toHaveLength(2)
  expect(sheets[0]?.rows[1]?.[0]).toBe('0001')
  expect(suggestMapping(fields, sheets[0]?.rows[0] ?? []).name).toBe(-1)
})

it('全量检测重复整行与字段错误，改映射只改变副本，越界映射被拒绝', () => {
  const mapping = { code: 0, name: 1, status: 2 }
  const rows = [row('2', ['001', '甲', '有效']), row('3', ['001', '甲', '有效']), row('4', ['', '乙', '未知'])]
  const problems = importProblems({ fields, mapping }, rows)
  expect(problems.get('2')).toContain('duplicate')
  expect(problems.get('3')).toContain('duplicate')
  expect(problems.get('4')).toEqual(['code', 'status'])
  expect(() => parseMapping(fields, ['一列'], { code: 2 })).toThrow('mapping')
  expect(importContent({ fields, mapping: { ...mapping, name: 0 } }, rows[0]!).name).toBe('001')
  expect(rows[0]?.cells[1]).toBe('甲')
})

it('格式伪装、公式文件和超限副本拒绝，不尝试编辑原件修复', () => {
  expect(() => parseImportFile(new TextEncoder().encode('code,name\nA,B'), '伪装.xlsx')).toThrow('format')
  const book = XLSX.utils.book_new(), sheet = XLSX.utils.aoa_to_sheet([['字段'], ['文字']])
  sheet.A2 = { t: 'n', f: '1+1', v: 2 }
  XLSX.utils.book_append_sheet(book, sheet, '公式')
  const bytes: unknown = XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })
  if (!(bytes instanceof Uint8Array)) throw new Error('Invalid test workbook')
  expect(() => parseImportFile(bytes, '公式.xlsx')).toThrow('formula')
  expect(() => parseImportFile(new Uint8Array(9 * 1024 * 1024), '超限.csv')).toThrow('large')
})
