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
