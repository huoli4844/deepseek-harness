// @vitest-environment jsdom
/** 验证编辑与删除弹窗只在人员点击确认后发起同源提交。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
import { businessFormsZh } from '../src/client/modules/business-forms/business-forms-locales.ts'
import { equipmentZh } from '../src/client/modules/business-modules/equipment-locales.ts'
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
