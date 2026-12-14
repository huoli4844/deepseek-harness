/** 航宇待办面板唯一网络入口；请求只访问航宇插件自己的 Host 路由。 */
import type { HangyuTodoItem, HangyuTodoPatch } from './model.ts'

const BASE = '/yuanshu-hangyu-tasks/todos'

function headers(init?: RequestInit): Headers {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw Object.assign(new Error('需要登录航宇智造账号'), { kind: 'login' })
  const result = new Headers(init?.headers)
  result.set('authorization', `Bearer ${token}`)
  result.set('X-Active-Tenant', localStorage.getItem('yuanshu-active-tenant') ?? '')
  if (init?.body !== undefined) result.set('content-type', 'application/json')
  return result
}

/** 读取航宇待办清单。 */
export async function fetchHangyuTodos(signal?: AbortSignal): Promise<HangyuTodoItem[]> {
  return (await fetchHangyuSnapshot(signal)).data
}

/** 航宇待办快照包含宿主验证过的员工归属。 */
export async function fetchHangyuSnapshot(signal?: AbortSignal) {
  const response = await fetch(BASE, { headers: headers(), ...(signal === undefined ? {} : { signal }) })
  if (!response.ok) throw new Error(`待办事项读取失败（${response.status}）`)
  const payload = await response.json() as { owner: string; data: HangyuTodoItem[] }
  return payload
}

/** 修改航宇待办状态。 */
export async function patchHangyuTodo(id: string, patch: HangyuTodoPatch): Promise<HangyuTodoItem | undefined> {
  const response = await fetch(`${BASE}/${encodeURIComponent(id)}`, {
    method: 'PATCH', headers: headers({ body: '{}' }), body: JSON.stringify(patch),
  })
  if (response.status === 404) return undefined
  if (!response.ok) throw new Error(`待办事项更新失败（${response.status}）`)
  const payload = await response.json() as { data?: HangyuTodoItem }
  return payload.data
}

/** 删除航宇待办。 */
export async function deleteHangyuTodo(id: string): Promise<boolean> {
  const response = await fetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE', headers: headers() })
  return response.ok
}
