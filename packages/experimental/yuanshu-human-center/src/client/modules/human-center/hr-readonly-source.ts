/** 人力只读接口公共读取：复用当前员工令牌与租户头，统一响应包装校验。 */
import { BusinessReadError, businessObject } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { sameRefreshedAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/**
 * 读取同源人力只读接口的 data 字段；身份或租户变化、HTTP 失败与响应无效分别抛出。
 * @param path - 工作台同源代理路径。
 * @param signal - 请求取消信号。
 * @returns 响应中的 data 字段原值，由各业务源继续校验。
 */
export async function readHrReadonlyData(path: string, signal: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new BusinessReadError(401)
  const response = await fetch(path, {
    signal, cache: 'no-store', headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
  })
  if (!sameRefreshedAccess(token, localStorage.getItem('workbench-client-token'))
    || tenant !== localStorage.getItem('yuanshu-active-tenant')) {
    throw new BusinessReadError(409)
  }
  if (!response.ok) throw new BusinessReadError(response.status)
  const raw: unknown = await response.json()
  if (!businessObject(raw)) throw new Error('人力只读响应无效')
  const code = raw.code
  if (code !== undefined && ![0, 200, '0', '200'].includes(code as number | string)) {
    throw new Error('人力只读响应无效')
  }
  if (!('data' in raw)) throw new Error('人力只读响应缺少 data')
  return raw.data
}
