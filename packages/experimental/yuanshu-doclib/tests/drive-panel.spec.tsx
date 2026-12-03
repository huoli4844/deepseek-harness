// @vitest-environment jsdom
/** 验证个人与公共空间由服务端列表驱动，目录点击与上传带明确空间。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { DrivePanel } from '../src/client/drive/DrivePanel.tsx'
import { t } from './support.client.ts'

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
  const { container } = render(<DrivePanel area="personal" t={t} onPreview={vi.fn()} />)
  fireEvent.click(await screen.findByRole('button', { name: '📁 合同' }))
  await waitFor(() => { expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('area=personal&parent=7'), expect.anything()) })
  const input = container.querySelector('input[type="file"]')
  if (!input) throw new Error('missing upload input')
  fireEvent.change(input, { target: { files: [new File(['data'], '合同.xlsx')] } })
  await waitFor(() => { expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/drive/upload?area=personal&parent=7'), expect.objectContaining({ method: 'POST' })) })
  expect(await screen.findByText('已上传 1 个文件')).toBeDefined()
})
