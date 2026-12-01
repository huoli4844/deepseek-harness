// @vitest-environment jsdom
/** 顶栏 Web 入口交互与凭据隔离测试，不打开真实浏览器，不消费后台票据。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { OpenConsoleButton } from '../src/client/modules/console-sso/index.ts'
import { ConsoleTicketError, loadConsoleUrl } from '../src/client/modules/console-sso/source.ts'
import { zh } from '../src/client/core/locales/locales.ts'

const messages: Readonly<Record<string, string>> = zh
const t = (key: string) => messages[key] ?? key
const url = 'https://backend.test/api/v1/auth/console-sso?ticket=once'
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('成功申请后只打开票据地址，等待及冷却期间禁止重复点击', async () => {
  const pending = Promise.withResolvers<string>()
  const request = vi.fn(() => pending.promise)
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  render(<OpenConsoleButton t={t} request={request} />)
  const button = screen.getByRole('button', { name: zh['header.openWeb'] })
  fireEvent.click(button)
  fireEvent.click(button)
  expect(request).toHaveBeenCalledTimes(1)
  expect(open).not.toHaveBeenCalled()
  pending.resolve(url)
  await waitFor(() => { expect(open).toHaveBeenCalledWith(url, '_blank', 'noopener,noreferrer') })
  expect(button.hasAttribute('disabled')).toBe(true)
})

it('无控制台权限时弹窗显示后台原因，不打开首页或票据', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  render(<OpenConsoleButton t={t} request={async () => { throw new ConsoleTicketError(403, '当前账号没有元枢 Web 端访问权限') }} />)
  fireEvent.click(screen.getByRole('button', { name: zh['header.openWeb'] }))
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', '当前账号没有元枢 Web 端访问权限')
  expect(open).not.toHaveBeenCalled()
})

it('每次使用当前租户申请，不在 URL 中发送员工令牌', async () => {
  localStorage.setItem('workbench-client-token', 'employee')
  localStorage.setItem('yuanshu-active-tenant', '3')
  const fetchMock = vi.fn(async () => Response.json({ data: { url } }))
  vi.stubGlobal('fetch', fetchMock)
  await loadConsoleUrl(new AbortController().signal)
  expect(fetchMock).toHaveBeenCalledWith('/yuanshu-workbench/console-ticket', expect.objectContaining({
    method: 'POST', headers: { authorization: 'Bearer employee', 'X-Active-Tenant': '3' },
  }))
  localStorage.setItem('yuanshu-active-tenant', '4')
  await loadConsoleUrl(new AbortController().signal)
  expect(fetchMock).toHaveBeenLastCalledWith('/yuanshu-workbench/console-ticket', expect.objectContaining({
    headers: { authorization: 'Bearer employee', 'X-Active-Tenant': '4' },
  }))
})

it('申请过程中切换租户时丢弃旧租户票据', async () => {
  localStorage.setItem('workbench-client-token', 'employee')
  localStorage.setItem('yuanshu-active-tenant', '3')
  vi.stubGlobal('fetch', vi.fn(async () => {
    localStorage.setItem('yuanshu-active-tenant', '4')
    return Response.json({ data: { url } })
  }))
  await expect(loadConsoleUrl(new AbortController().signal)).rejects.toMatchObject({ status: 409 })
})
