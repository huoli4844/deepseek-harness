/** 核验个人网盘目录响应的真实路径项格式；不访问线上服务。 */
import { afterEach, expect, it, vi } from 'vitest'
import { listDrive } from '../src/client/drive/source.ts'

afterEach(() => { vi.unstubAllGlobals() })

it('路径项的空 kind 按文件夹解析，普通列表条目仍严格校验', async () => {
  vi.stubGlobal('localStorage', { getItem: (key: string) => key === 'workbench-client-token' ? 'test-token' : 'tenant-1' })
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => Response.json({ code: 200, message: 'success', data: {
    entries: [{ id: 4, name: '报告.xlsx', kind: 'file', size_bytes: 12 }],
    path: [{ id: 3, name: '工作区产物', kind: '', size_bytes: 0 }], total: 1,
  } })))
  const page = await listDrive('personal', 3, 1, new AbortController().signal)
  expect(page.path).toEqual([expect.objectContaining({ id: 3, name: '工作区产物', kind: 'folder' })])
  expect(page.entries).toEqual([expect.objectContaining({ id: 4, kind: 'file' })])
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => Response.json({ code: 200, message: 'success', data: {
    entries: [{ id: 4, name: '异常项', kind: '' }], path: [], total: 1,
  } })))
  await expect(listDrive('personal', 3, 1, new AbortController().signal)).rejects.toThrow('invalid-response')
})
