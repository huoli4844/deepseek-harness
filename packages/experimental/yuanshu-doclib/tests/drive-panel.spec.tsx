// @vitest-environment jsdom
/** 验证个人与公共空间由服务端列表驱动，目录点击与上传带明确空间。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { DrivePanel } from '../src/client/drive/DrivePanel.tsx'
import { t, urlText } from './support.client.ts'

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

it('个人网盘进入目录后上传文件，始终传 personal 和当前目录编号', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://localhost')
    if (url.pathname.endsWith('/drive/upload')) return Response.json({ code: 0, data: {} })
    const parent = url.searchParams.get('parent')
    return Response.json({ code: 0, data: { path: parent === '0' ? [] : [
      { id: 7, name: '合同', kind: 'folder', size_bytes: 0 },
    ], entries: parent === '0' ? [{ id: 7, name: '合同', kind: 'folder', size_bytes: 0 }] : [], total: parent === '0' ? 1 : 0 } })
  })
  vi.stubGlobal('fetch', fetchMock)
  const treeHost = document.createElement('div')
  document.body.append(treeHost)
  const { container } = render(<DrivePanel area="personal" t={t} treeHost={treeHost} onPreview={vi.fn()} />)
  expect(await screen.findByRole('button', { name: '展开目录 合同' })).toBeDefined()
  fireEvent.click(await within(screen.getByRole('table')).findByRole('button', { name: '合同' }))
  await waitFor(() => { expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('area=personal&parent=7'), expect.anything()) })
  const input = container.querySelector('input[type="file"]')
  if (!input) throw new Error('missing upload input')
  fireEvent.change(input, { target: { files: [new File(['data'], '合同.xlsx')] } })
  await waitFor(() => { expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/drive/upload?area=personal&parent=7'), expect.objectContaining({ method: 'POST' })) })
  expect(await screen.findByText('已上传 1 个文件')).toBeDefined()
  treeHost.remove()
})

it('公共网盘左侧按需展开目录，选择目录后右侧显示对应文件', async () => {
  localStorage.setItem('workbench-client-token', 'test-token')
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://localhost')
    const parent = url.searchParams.get('parent')
    const root = [{ id: 7, name: '合同', kind: 'folder', parent_id: 0, size_bytes: 0 }]
    const nested = [{ id: 8, name: '采购', kind: 'folder', parent_id: 7, size_bytes: 0 }]
    const file = [{ id: 9, name: '清单.xlsx', kind: 'file', parent_id: 8, size_bytes: 12 }]
    const entries = parent === '0' ? root : parent === '7' ? nested : file
    const path = parent === '0' ? [] : parent === '7' ? root : [...root, ...nested]
    return Response.json({ code: 0, data: { path, entries, total: entries.length } })
  })
  vi.stubGlobal('fetch', fetchMock)
  const treeHost = document.createElement('div')
  document.body.append(treeHost)
  render(<DrivePanel area="public" t={t} treeHost={treeHost} onPreview={vi.fn()} />)
  expect(await screen.findByRole('button', { name: '展开目录 合同' })).toBeDefined()
  expect(fetchMock.mock.calls.every(([input]) => urlText(input).includes('area=public'))).toBe(true)
  expect(fetchMock.mock.calls.some(([input]) => urlText(input).includes('parent=7'))).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: '展开目录 合同' }))
  expect(await screen.findByRole('button', { name: '展开目录 采购' })).toBeDefined()
  fireEvent.click(screen.getByRole('button', { name: '展开目录 采购' }))
  const tree = screen.getByRole('list', { name: '网盘路径' })
  fireEvent.click(tree.querySelectorAll('button')[4])
  expect(await screen.findByText('清单.xlsx')).toBeDefined()
  const table = screen.getByRole('table')
  expect(within(table).queryByRole('columnheader', { name: '操作' })).toBeNull()
  fireEvent.contextMenu(within(table).getByRole('button', { name: '清单.xlsx' }))
  expect(screen.getByRole('menuitem', { name: '下载' })).toBeDefined()
  expect(fetchMock.mock.calls.some(([input]) => urlText(input).includes('area=public&parent=8'))).toBe(true)
  treeHost.remove()
})
