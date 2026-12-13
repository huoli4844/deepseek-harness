// @vitest-environment jsdom
/** 验证编辑与删除弹窗只在人员点击确认后发起同源提交。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
import { businessFormsZh } from '../src/client/modules/business-forms/business-forms-locales.ts'
import { equipmentZh } from '../src/client/modules/business-modules/equipment-locales.ts'
import { BatchDeleteDialog } from '../src/client/modules/business-forms/BatchDeleteDialog.tsx'
import { RecordChangeDialog } from '../src/client/modules/business-forms/RecordChangeDialog.tsx'
import type { RecordChangeDraft } from '../src/business-forms/record-change.ts'

const strings: Readonly<Record<string, string>> = { ...businessFormsZh, ...equipmentZh }
const t: WorkbenchT = (key, values) => Object.entries(values ?? {}).reduce(
  (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), strings[key] ?? key)
const id = '00000000-0000-4000-8000-000000000001'
const deletion: RecordChangeDraft = { id, kind: 'delete', title: '删除客户', target: '甲客户 · C-41 · ID 41',
  fields: [], original: {}, content: {} }
const editing: RecordChangeDraft = { id, kind: 'edit', title: '更新客户', target: '甲客户 · C-41 · ID 41',
  fields: [{ key: 'name', label: '名称', type: 'string', required: true }],
  original: { name: '甲客户' }, content: { name: '乙客户' } }

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

it('删除确认弹窗展示目标，取消不发请求，确认后才提交', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '7')
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({ data: { completed: true } }))
  vi.stubGlobal('fetch', fetcher)
  const close = vi.fn()
  render(<RecordChangeDialog draft={deletion} session="customer-chat" t={t} onClose={close} />)
  expect(screen.getByRole('dialog', { name: '删除记录确认' }).textContent).toContain('C-41')
  expect(fetcher).not.toHaveBeenCalled()
  fireEvent.click(screen.getAllByRole('button', { name: '取消' })[1]!)
  expect(close).toHaveBeenCalledOnce()
  expect(fetcher).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '确认删除' }))
  expect((await screen.findByRole('status')).textContent).toContain('记录已删除')
  expect(fetcher).toHaveBeenCalledOnce()
  expect(fetcher.mock.calls[0]?.[0]).toContain('/record-change-submit?')
})

it('编辑显示原值与新值，确认前没有写入', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '7')
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({ data: { completed: true } }))
  vi.stubGlobal('fetch', fetcher)
  render(<RecordChangeDialog draft={editing} session="customer-chat" t={t} onClose={() => {}} />)
  expect(screen.getByRole('region', { name: '待确认的修改' }).textContent).toContain('甲客户 → 乙客户')
  expect(fetcher).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '确认修改' }))
  expect((await screen.findByRole('status')).textContent).toContain('记录已修改')
  expect(fetcher).toHaveBeenCalledOnce()
})

it('全选、取消一项后只按顺序提交剩余记录，确认前无请求', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '7')
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({ data: { completed: true } }))
  vi.stubGlobal('fetch', fetcher)
  const rows = ['甲', '乙', '丙'].map((target, i) => ({ target, id: String(i), completed: false, uncertain: false }))
  render(<BatchDeleteDialog draft={{ ...deletion, rows }} session="chat" t={t} onClose={() => {}} />)
  expect(screen.getByRole('checkbox', { name: /全选/u, checked: true })).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: '乙' }))
  expect(fetcher).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '确认删除（2 条）' }))
  await vi.waitFor(() =>{  expect(screen.getAllByRole('status')).toHaveLength(2) })
  expect(fetcher.mock.calls.map(call => call[1]?.body)).toEqual([JSON.stringify({ id: '0' }), JSON.stringify({ id: '2' })])
})

it('按 Excel 编码替换勾选，错误清单清空选择，确认只提交匹配项目', async () => {
  const { utils, write } = await import('xlsx')
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '7')
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({ data: { completed: true } }))
  vi.stubGlobal('fetch', fetcher)
  const rows = ['A', 'B'].map(code => ({ projectCode: code, projectName: code, target: code,
    id: code, completed: false, uncertain: false }))
  render(<BatchDeleteDialog draft={{ ...deletion, rows }} session="chat" t={t} onClose={() => {}} />)
  async function upload(codes: readonly string[]) {
    const book = utils.book_new()
    utils.book_append_sheet(book, utils.aoa_to_sheet([['项目编码'], ...codes.map(code => [code])]), '项目')
    const bytes = write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
    fireEvent.change(screen.getByLabelText('选择删除清单', { selector: 'input' }), {
      target: { files: [{ arrayBuffer: async () => bytes }] },
    })
  }
  for (const invalid of [['A', 'A'], ['unknown']]) {
    await upload(invalid)
    await screen.findByText(/请核对项目编码/u)
    expect(screen.getByRole('button', { name: '确认删除（0 条）' }).hasAttribute('disabled')).toBe(true)
  }
  await upload(['B'])
  await screen.findByText('已勾选清单中的 1 个项目')
  expect(fetcher).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '确认删除（1 条）' }))
  await vi.waitFor(() => { expect(fetcher).toHaveBeenCalledOnce() })
  expect(fetcher.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ id: 'B' }))
})

it('单项目确认展示预览影响，后台阻止时禁用确认', () => {
  render(<RecordChangeDialog draft={{ ...deletion, blocked: true, impact: ['后台已阻止删除', '保留主数据'] }}
    session="chat" t={t} onClose={() => {}} />)
  expect(screen.getByText('保留主数据')).toBeTruthy()
  expect(screen.getByRole('button', { name: '确认删除' }).hasAttribute('disabled')).toBe(true)
  expect(screen.queryByRole('checkbox')).toBeNull()
})

it('140 条记录分页浏览时保留跨页选择，全选仍覆盖全部页面', () => {
  const rows = Array.from({ length: 140 }, (_, i) => ({ id: String(i), target: '项目-' + String(i + 1), completed: false, uncertain: false }))
  render(<BatchDeleteDialog draft={{ ...deletion, rows }} session="chat" t={t} onClose={() => {}} />)
  expect(screen.getAllByRole('checkbox')).toHaveLength(11)
  fireEvent.click(screen.getByRole('checkbox', { name: '项目-1' }))
  for (let page = 1; page < 14; page++) fireEvent.click(screen.getByRole('button', { name: 'batch.next' }))
  expect(screen.getByRole('button', { name: 'batch.next' }).hasAttribute('disabled')).toBe(true)
  fireEvent.click(screen.getByRole('checkbox', { name: '项目-140' }))
  expect(screen.getByRole('button', { name: '确认删除（138 条）' })).toBeTruthy()
  for (let page = 14; page > 1; page--) fireEvent.click(screen.getByRole('button', { name: 'batch.previous' }))
  expect(screen.getByRole('checkbox', { name: '项目-1', checked: false })).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: /全选/u }))
  expect(screen.getByRole('button', { name: '确认删除（140 条）' })).toBeTruthy()
})
