/** Web 登录客户端数据层：经同源宿主申请票据，凭据不进入跳转地址或展示层。 */

/** 票据申请失败，状态供界面选择本地化提示；业务消息来自后台正式回执。 */
export class ConsoleTicketError extends Error {
  constructor(readonly status: number, readonly detail?: string) { super('Console ticket request failed') }
}

/** 每次点击读取当前员工与当前租户，签发后核对账号未切换，不缓存一次性 URL。 */
export async function loadConsoleUrl(signal: AbortSignal): Promise<string> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token) throw new ConsoleTicketError(401)
  const response = await fetch('/yuanshu-workbench/console-ticket', {
    method: 'POST', signal, credentials: 'same-origin', cache: 'no-store',
    headers: { authorization: `Bearer ${token}`, ...(tenant ? { 'X-Active-Tenant': tenant } : {}) },
  })
  const body: unknown = await response.json().catch(() => undefined)
  if (!response.ok) {
    const message = typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string'
      ? body.message : undefined
    throw new ConsoleTicketError(response.status, message)
  }
  if (token !== localStorage.getItem('workbench-client-token') || tenant !== localStorage.getItem('yuanshu-active-tenant')) {
    throw new ConsoleTicketError(409)
  }
  const data = typeof body === 'object' && body !== null && 'data' in body ? body.data : undefined
  if (typeof data !== 'object' || data === null || !('url' in data) || typeof data.url !== 'string') {
    throw new ConsoleTicketError(502)
  }
  return data.url
}
