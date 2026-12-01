/** 控制台 SSO 契约测试：仅签发票据，保留拒绝原因，不提前消费或泄露长期凭据。 */
import { afterEach, expect, it, vi } from 'vitest'
import { ConsoleSsoError, parseConsoleTicket, requestConsoleTicket } from '../src/console-sso/source.ts'

const ticket = () => ({ url: 'https://backend.test/api/v1/auth/console-sso?ticket=once',
  expires_at: new Date(Date.now() + 90_000).toISOString(), expires_in: 89 })
afterEach(() => { vi.unstubAllGlobals() })

it('按当前员工与租户无请求体申请票据，不调用消费接口', async () => {
  const data = ticket()
  const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ code: 200, data }))
  vi.stubGlobal('fetch', fetchMock)
  await expect(requestConsoleTicket('https://backend.test', 'Bearer employee', '3', new AbortController().signal)).resolves.toEqual(data)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  expect(fetchMock).toHaveBeenCalledWith(new URL('https://backend.test/api/v1/apps/deepseek-harness/console-ticket'),
    expect.objectContaining({ method: 'POST', redirect: 'error', headers: { authorization: 'Bearer employee', 'X-Active-Tenant': '3', accept: 'application/json', 'content-type': 'application/json' } }))
  expect(fetchMock.mock.calls[0]?.[1]).not.toHaveProperty('body')
})

it('后台拒绝控制台权限时保留状态和业务原因', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 403, message: '当前账号没有元枢 Web 端访问权限' }, { status: 403 })))
  await expect(requestConsoleTicket('https://backend.test', 'Bearer employee', '3', new AbortController().signal))
    .rejects.toMatchObject({ status: 403, message: '当前账号没有元枢 Web 端访问权限' })
})

it.each([
  'javascript:alert(1)', 'https://backend.test/',
  'https://backend.test/api/v1/auth/console-sso?ticket=once&access_token=secret',
  'https://user:secret@backend.test/api/v1/auth/console-sso?ticket=once',
])('拒绝不符合一次性票据契约的地址 %s', (url) => {
  expect(() => parseConsoleTicket({ ...ticket(), url })).toThrow(ConsoleSsoError)
})

it('票据已过期时要求重新申请', () => {
  expect(() => parseConsoleTicket({ ...ticket(), expires_at: '2020-01-01T00:00:00Z' })).toThrow(ConsoleSsoError)
})
