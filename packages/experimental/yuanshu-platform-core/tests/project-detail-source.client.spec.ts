// @vitest-environment jsdom
/** 项目详情数据层区分空记录、权限拒绝与业务失败；不请求真实后台。 */
import { afterEach, expect, it, vi } from 'vitest'
import { loadProjectDetails } from '../src/client/modules/platform-home/project-detail-source.ts'

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it('空列表保留为成功，权限拒绝和业务失败保留失败原因', async () => {
  localStorage.setItem('workbench-client-token', 'employee')
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.endsWith('/stakeholders')) return Response.json({ code: 403, data: { items: [] } })
    if (url.endsWith('/documents')) return Response.json({ code: 403, message: 'denied' }, { status: 403 })
    return Response.json({ code: 200, data: { items: [], total: 0 } })
  }))
  const result = await loadProjectDetails('EP220501', new AbortController().signal)
  expect(result.milestones).toEqual({ data: { items: [], total: 0 }, failed: false })
  expect(result.stakeholders).toEqual({ failed: true, status: 403 })
  expect(result.documents).toEqual({ failed: true, status: 403 })
})
it('按当前页签请求资源，不读取尚未查看的文档采购等数据', async () => {
  localStorage.setItem('workbench-client-token', 'employee')
  const request = vi.fn(async (_url: string) => Response.json({ code: 200, data: { items: [] } }))
  vi.stubGlobal('fetch', request)
  await loadProjectDetails('P001', new AbortController().signal, 'cost')
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls.map(call => String(call[0]))).toEqual([
    '/yuanshu-workbench/projects/P001/budgets', '/yuanshu-workbench/projects/P001/finance-summary',
  ])
})
