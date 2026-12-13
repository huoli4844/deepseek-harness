/** 验证宿主将反馈类型固定为工作台，并拒绝缺少文件标识的上传回执。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createFeedback, uploadFeedbackFile } from '../src/feedback/source.ts'

afterEach(() => { vi.unstubAllGlobals() })

const auth = { api: 'https://example.invalid', authorization: 'Bearer test' }

it('宿主提交时强制填写 dsh_workbench 类型', async () => {
  const fetchMock = vi.fn(async (_url: URL, options: RequestInit) => {
    expect(JSON.parse(typeof options.body === 'string' ? options.body : '')).toEqual({
      content: '问题描述', issue_type: 'dsh_workbench', attachments: [],
      page_path: '/yuanshu-workbench/tasks', page_title: '我的任务',
    })
    return Response.json({ code: 200, message: '成功', data: { id: 1 } })
  })
  vi.stubGlobal('fetch', fetchMock)
  await createFeedback(auth, '问题描述', [], '/yuanshu-workbench/tasks', '我的任务')
  expect(fetchMock).toHaveBeenCalledOnce()
})

it('上传回执没有真实文件标识时拒绝提交附件', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 200, message: '成功', data: { url: '/file' } })))
  await expect(uploadFeedbackFile(auth, new Blob(['image'], { type: 'image/png' }), 'screen.png'))
    .rejects.toThrow('文件标识')
})
