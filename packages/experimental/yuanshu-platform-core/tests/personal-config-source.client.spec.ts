// @vitest-environment jsdom
/** 个人配置来源验证：分页定位、完整回执和身份切换拒绝。 */
import { afterEach, expect, it, vi } from 'vitest'
import { configurationSource } from '../src/client/modules/personal-config/source.ts'
const config = { schemaVersion: 1, appearance: { theme: 'light', textSize: 'normal' },
  assistant: { placement: 'embedded', closeOnKnowledge: false, hideOnLeave: false, openOnEdge: false }, personalPages: [], skills: [], agents: [] }
function source() {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '1')
  return configurationSource('1:2', new AbortController().signal)
}
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals() })
it('登录定位本人的命名配置并读取完整 JSON', async () => {
  const request = vi.fn().mockResolvedValueOnce(Response.json({ code: 200, data: { list: [{ id: 3, name: 'yuanshu-workbench-v1' }], total: 1 } }))
    .mockResolvedValueOnce(Response.json({ code: 200, data: { id: 3, config } }))
  vi.stubGlobal('fetch', request)
  expect(await source().load()).toEqual({ id: '3', config })
  expect(request.mock.calls[1]?.[0]).toBe('/yuanshu-workbench/personal-config?id=3')
})
it('账号变化不提交旧配置，业务失败不报告成功', async () => {
  const io = source(); const request = vi.fn(async () => Response.json({ code: 500 }))
  vi.stubGlobal('fetch', request)
  await expect(io.load()).rejects.toThrow('读取失败')
  localStorage.setItem('yuanshu-active-tenant', 'other')
  await expect(io.load()).rejects.toThrow('登录身份已变化')
  expect(request).toHaveBeenCalledTimes(1)
})
