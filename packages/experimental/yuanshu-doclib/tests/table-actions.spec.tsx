// @vitest-environment jsdom
/** 验证资料库远端文件的预览与下载入口。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { FileActions } from '@deepseek-ai/dsh-client-ui-file-actions/types'
import { DoclibWorkbench } from '../src/client/DoclibWorkbench.tsx'
import { remoteStub, sessionsStub, t, urlText } from './support.client.ts'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

it('远端文档预览弹窗的详情入口保留字段详情，并可直接下载到本地', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const url = urlText(input)
    if (url.includes('/collections')) return Response.json({ data: { list: [
      { id: 'col-1', code: 'project', name: '项目资料' },
    ], total: 1 } })
    if (url.includes('/files/file-9/preview')) {
      return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'application/pdf' } })
    }
    if (url.includes('/documents/doc-1')) return Response.json({ data: { document: {
      id: 'doc-1', title: '质量手册', original_name: 'quality.pdf', directory_path: '体系文件第三套/质量手册',
      mime_type: 'application/pdf', sensitivity: 'internal', parse_status: 'parsed', tags_json: '',
      created_at: '2026-11-25T00:30:00+08:00', updated_at: '2026-11-25T01:00:00+08:00', file_id: 'file-9',
    } } })
    return Response.json({ data: { list: [
      { id: 'doc-1', title: '质量手册', original_name: 'quality.pdf', directory_path: '体系文件第三套/质量手册',
        mime_type: 'application/pdf', sensitivity: 'internal', parse_status: 'parsed', tags_json: '',
        created_at: '2026-11-25T00:30:00+08:00', updated_at: '2026-11-25T01:00:00+08:00' },
    ], page: 1, page_size: 20, total: 1 } })
  })
  vi.stubGlobal('fetch', fetchMock)
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
  const save = vi.fn(async () => ({ status: 'saved' as const, path: '/Users/me/quality.pdf' }))
  const fileActions = { save, copyImage: vi.fn(), canSaveAs: true } as unknown as FileActions
  render(<DoclibWorkbench t={t} sessions={sessionsStub()} remote={remoteStub()} fileActions={fileActions} />)

  fireEvent.click(screen.getByRole('button', { name: '项目文件夹' }))
  fireEvent.click(await screen.findByRole('button', { name: '质量手册' }))
  await screen.findByRole('dialog', { name: '文件预览' })
  fireEvent.click(screen.getByRole('button', { name: '详情' }))
  const detail = await screen.findByRole('dialog', { name: '文档详情' })
  fireEvent.click(within(detail).getByRole('button', { name: '下载到本地' }))
  await waitFor(() => { expect(save).toHaveBeenCalled() })
  const [source, mode] = save.mock.calls[0] as unknown as [
    { name: string; mediaType: string }, string,
  ]
  expect(mode).toBe('saveAs')
  expect(source.name).toBe('quality.pdf')
  expect(source.mediaType).toBe('application/pdf')
})
