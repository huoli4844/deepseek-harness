/** 常用办理数据层：经同源授权代理读取请购、报销与公告，并提交白名单业务写操作。 */
import {
  BusinessReadError,
  businessObject,
  queryBusinessResource,
  sameRefreshedAccess,
  writeBusinessResource,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 公告代理地址，与宿主注册路由保持一致。 */
export const NOTICES_PROXY_PATH = '/yuanshu-workbench/notices/active'

/** 常用办理数据入口；测试可注入 fake 替换网络访问。 */
export interface AffairsSource {
  readonly loadRequisitions: (signal: AbortSignal) => Promise<unknown>
  readonly loadExpenseReports: (signal: AbortSignal) => Promise<unknown>
  readonly loadNotices: (signal: AbortSignal) => Promise<unknown>
  readonly createRequisition: (body: Readonly<Record<string, unknown>>, signal: AbortSignal) => Promise<unknown>
  readonly createExpenseReport: (body: Readonly<Record<string, unknown>>, signal: AbortSignal) => Promise<unknown>
  readonly addExpenseLine: (id: string, body: Readonly<Record<string, unknown>>, signal: AbortSignal) => Promise<unknown>
  readonly submitExpenseReport: (id: string, signal: AbortSignal) => Promise<unknown>
}

const NUMERIC_ID = /^[1-9]\d*$/u

async function readNotices(signal: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new BusinessReadError(401)
  const response = await fetch(NOTICES_PROXY_PATH, {
    signal, cache: 'no-store', headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
  })
  if (!sameRefreshedAccess(token, localStorage.getItem('workbench-client-token'))
    || tenant !== localStorage.getItem('yuanshu-active-tenant')) {
    throw new BusinessReadError(409)
  }
  if (!response.ok) throw new BusinessReadError(response.status)
  const raw: unknown = await response.json()
  if (!businessObject(raw)) throw /* plain-error: 同源代理响应非对象，无法解析公告数据 */ new Error('Invalid notice response')
  return raw
}

function assertRecordId(id: string): string {
  if (!NUMERIC_ID.test(id)) throw /* plain-error: 报销单标识来自接口回执，无效时不拼接后续请求路径 */ new Error('报销单标识无效')
  return id
}

/**
 * 创建实际访问元枢后台的数据入口。
 * @returns 常用办理数据入口。
 */
export function createLiveAffairsSource(): AffairsSource {
  return {
    loadRequisitions: signal => queryBusinessResource('requisitions', { page: '1', page_size: '50' }, signal),
    loadExpenseReports: signal => queryBusinessResource('expense-reports', {}, signal),
    loadNotices: readNotices,
    createRequisition: (body, signal) => writeBusinessResource('/api/v1/apps/shaoshi/requisitions', 'POST', body, signal),
    createExpenseReport: (body, signal) =>
      writeBusinessResource('/api/v1/apps/shaoshi/expense-reports', 'POST', body, signal),
    addExpenseLine: (id, body, signal) =>
      writeBusinessResource(`/api/v1/apps/shaoshi/expense-reports/${assertRecordId(id)}/lines`, 'POST', body, signal),
    submitExpenseReport: (id, signal) =>
      writeBusinessResource(`/api/v1/apps/shaoshi/expense-reports/${assertRecordId(id)}/submit`, 'POST', {}, signal),
  }
}
