// @vitest-environment jsdom
/** 验证普通对话在已登录企业工作台内也会绑定并续租当前员工会话。 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ACCESS_TOKEN_REFRESHED_EVENT } from '../src/client/token-refresh.ts'
import { useAssistantSessionBinding } from '../src/client/modules/business-forms/session-binding.ts'

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

function browserSession(): void {
  localStorage.setItem('workbench-client-token', 'token-a')
  localStorage.setItem('yuanshu-active-tenant', '7')
}

function bindFetch() {
  return vi.fn<typeof fetch>(async () => Response.json({ data: { bound: true, account: '7:8' } }))
}

it('会话活跃且已登录时绑定员工租约，未启用时不请求', async () => {
  browserSession()
  const request = bindFetch()
  vi.stubGlobal('fetch', request)
  renderHook(({ enabled }: { enabled: boolean }) => { useAssistantSessionBinding('s1', enabled) }, { initialProps: { enabled: false } })
  await Promise.resolve()
  expect(request).not.toHaveBeenCalled()
  cleanup()
  renderHook(() => { useAssistantSessionBinding('s1', true) })
  await waitFor(() => { expect(request).toHaveBeenCalledTimes(1) })
  const [url, init] = request.mock.calls[0]!
  expect(url).toBe('/yuanshu-workbench/assistant-session/bind?session_id=s1&scope=query')
  expect(init).toMatchObject({
    method: 'POST',
    headers: { authorization: 'Bearer token-a', 'X-Active-Tenant': '7' },
  })
})

it('访问令牌轮换后立即重新绑定当前会话', async () => {
  browserSession()
  const request = bindFetch()
  vi.stubGlobal('fetch', request)
  renderHook(() => { useAssistantSessionBinding('s1', true) })
  await waitFor(() => { expect(request).toHaveBeenCalledTimes(1) })
  act(() => { window.dispatchEvent(new Event(ACCESS_TOKEN_REFRESHED_EVENT)) })
  await waitFor(() => { expect(request).toHaveBeenCalledTimes(2) })
})
