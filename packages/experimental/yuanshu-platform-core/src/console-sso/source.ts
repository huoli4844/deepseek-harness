/** 控制台 SSO 数据层：使用员工身份申请一次性票据，不消费票据、不记录凭据和跳转地址。 */

/** 保留后台业务状态与提示，供同源路由传递明确失败。 */
export class ConsoleSsoError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

/** 按正式契约校验一次性票据地址及有效期，拒绝携带长期凭据的跳转。 */
export function parseConsoleTicket(value: unknown): { readonly url: string; readonly expires_at: string; readonly expires_in: number } {
  if (typeof value !== 'object' || value === null || !('url' in value) || typeof value.url !== 'string'
    || !('expires_at' in value) || typeof value.expires_at !== 'string'
    || !('expires_in' in value) || typeof value.expires_in !== 'number'
    || !Number.isInteger(value.expires_in) || value.expires_in <= 0
    || !Number.isFinite(Date.parse(value.expires_at)) || Date.parse(value.expires_at) <= Date.now()) {
    throw new ConsoleSsoError(502, '后台未返回有效的 Web 登录票据，请重试')
  }
  let url: URL
  try { url = new URL(value.url) } catch { throw new ConsoleSsoError(502, '后台返回的 Web 登录地址无效') }
  if (!['http:', 'https:'].includes(url.protocol) || url.username !== '' || url.password !== ''
    || url.pathname !== '/api/v1/auth/console-sso' || !url.searchParams.get('ticket')
    || [...url.searchParams.keys()].some(key => key !== 'ticket') || url.hash !== '') {
    throw new ConsoleSsoError(502, '后台返回的 Web 登录地址不符合票据契约')
  }
  return { url: url.href, expires_at: value.expires_at, expires_in: value.expires_in }
}

/** 仅签发票据；后台负责账号、租户成员关系和 Web 控制台权限校验。 */
export async function requestConsoleTicket(api: string, authorization: string, tenant: string | undefined, signal: AbortSignal) {
  const response = await fetch(new URL('/api/v1/apps/deepseek-harness/console-ticket', api), {
    method: 'POST', redirect: 'error', signal,
    headers: { authorization, accept: 'application/json', 'content-type': 'application/json',
      ...(tenant ? { 'X-Active-Tenant': tenant } : {}) },
  })
  const body: unknown = await response.json().catch(() => undefined)
  const code = typeof body === 'object' && body !== null && 'code' in body ? body.code : undefined
  if (!response.ok || code !== 200) {
    const message = typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string'
      ? body.message : '申请 Web 登录票据失败，请稍后重试'
    const status = !response.ok ? response.status : typeof code === 'number' && code >= 400 && code <= 599 ? code : 502
    throw new ConsoleSsoError(status, message)
  }
  return parseConsoleTicket(typeof body === 'object' && body !== null && 'data' in body ? body.data : undefined)
}
