// @vitest-environment jsdom
/** 验证 A2UI 映射、分页、编辑副本和等待状态，禁止模型表面注入及源文件写回。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
import { importSurface, type ImportView } from '../src/business-forms/batch-import.ts'
import { ImportDialog } from '../src/client/modules/batch-import/ImportDialog.tsx'
import { importPage } from '../src/client/modules/batch-import/viewmodel.ts'
import { batchImportZh } from '../src/client/modules/batch-import/batch-import-locales.ts'
import { pendingImport, uploadImportFile } from '../src/client/modules/batch-import/source.ts'

const view: ImportView = { id: '00000000-0000-4000-8000-000000000001', title: '客户', fileName: '原件.csv',
  sheets: ['客户'], sheet: 0, header: 0, columns: ['编号', '名称'], fields: [
    { key: 'code', label: '客户编码', type: 'string', required: true }, { key: 'name', label: '客户名称', type: 'string', required: true },
  ], mapping: { code: 0, name: 1 }, revision: 1, running: false, total: 1,
  counts: { success: 0, failed: 0, uncertain: 0, pending: 1, sending: 0 }, lastSuccess: 0, dismissed: false,
  rows: [{ id: '0:2', sourceRow: 2, cells: ['001', '甲客户'], overrides: {}, state: 'pending' }] }
const strings: Readonly<Record<string, string>> = batchImportZh
const t: WorkbenchT = (key, values) => Object.entries(values ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), strings[key] ?? key)
const sort = { key: 'row', direction: 'asc' as const }
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })
function show(value = view, busy = false) {
  const mapping = vi.fn(), submit = vi.fn(), cancel = vi.fn()
  render(<ImportDialog view={value} page={importPage(value, 1, sort)} sort={sort} sheet={0} header={0} error="" busy={busy}
    groupColumn={-1} planSelection={[]} selectPlan={vi.fn()} applyPlan={vi.fn()} applyGroup={vi.fn()} selectGroup={vi.fn()}
    changeStep={vi.fn()} moveStep={vi.fn()} includeRow={vi.fn()} allowCachedFormulas={false} changeCachedFormulas={vi.fn()}
    editing={undefined} edits={{}} t={t} file={() => {}} layout={() => {}} mapping={mapping} selectLayout={() => {}}
    edit={() => {}} saveEdit={() => {}} changeEdit={() => {}} cancelEdit={() => {}}
    submit={submit} cancel={cancel} close={() => {}} navigate={() => {}} setSort={() => {}} />)
  return { mapping, submit, cancel }
}

it('第一行是业务字段，第二行下拉选择来源，切换只更新映射建议，确认按钮一次提交整批', () => {
  const actions = show()
  expect(screen.getByRole('dialog').textContent).toContain('源文件只读')
  expect(screen.getByRole('columnheader', { name: '客户编码 *' })).toBeTruthy()
  const select = screen.getByRole('combobox', { name: '客户编码' })
  fireEvent.change(select, { target: { value: '1' } })
  expect(actions.mapping).toHaveBeenCalledWith('code', 1)
  expect(actions.submit).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '确认导入剩余数据' }))
  expect(actions.submit).toHaveBeenCalledOnce()
  expect(screen.getByText('甲客户')).toBeTruthy()
})

it('导入中禁止重复提交及源范围修改，仍可停止后续调度', () => {
  const actions = show({ ...view, running: true })
  const file = screen.getByLabelText('选择 Excel / CSV')
  expect(file).toHaveProperty('disabled', true)
  expect(screen.queryByRole('button', { name: '确认导入剩余数据' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '停止后续导入' }))
  expect(actions.cancel).toHaveBeenCalledOnce()
})

it('将整批失败的具体原因和示例源行号集中显示', () => {
  show({ ...view, rows: [{ ...view.rows[0]!, state: 'failed', error: '字典取值未启用' }],
    counts: { ...view.counts, pending: 0, failed: 1 } })
  expect(screen.getByRole('alert').textContent).toContain('字典取值未启用')
  expect(screen.getByRole('alert').textContent).toContain('源行号：2')
})

it('全量排序在分页前执行，第十一页页码组至多十页，成功记录不在待处理表格中', () => {
  const rows = Array.from({ length: 401 }, (_, index) => ({ ...view.rows[0]!, id: String(index), sourceRow: index + 2, cells: [String(index), '名称'] }))
  const page = importPage({ ...view, rows }, 11, sort)
  expect(page.pageNumbers).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20])
  expect(page.rows[0]?.sourceRow).toBe(202)
})

it('只传 File 字节副本，不提交原路径、不写回或删除源文件', async () => {
  localStorage.setItem('workbench-client-token', 'test'); localStorage.setItem('yuanshu-active-tenant', '7')
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({ data: view }))
  vi.stubGlobal('fetch', fetcher)
  const file = new File(['编号,名称\n001,甲客户'], '原件.csv', { type: 'text/csv' })
  await uploadImportFile('chat', view.id, file, AbortSignal.timeout(1000))
  expect(fetcher).toHaveBeenCalledOnce()
  expect(fetcher.mock.calls[0]?.[1]?.body).toBe(file)
  expect(fetcher.mock.calls[0]?.[1]?.method).toBe('POST')
  expect(await file.text()).toBe('编号,名称\n001,甲客户')
})

it('受控 A2UI 表面遭篡改时拒绝渲染，固定组件配置有快照', async () => {
  localStorage.setItem('workbench-client-token', 'test'); localStorage.setItem('yuanshu-active-tenant', '7')
  expect(importSurface(view)).toMatchSnapshot()
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: { view, surface: { beginRendering: { root: 'arbitrary' } } } })))
  await expect(pendingImport('chat', AbortSignal.timeout(1000))).rejects.toThrow('surface')
})
