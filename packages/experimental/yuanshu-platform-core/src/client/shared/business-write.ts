/** 元枢业务写操作客户端：经同源白名单代理提交，校验凭证与回执；不依赖 React 或业务模型。 */
import { sameRefreshedAccess } from '../token-refresh.ts'
import { businessObject, BusinessReadError } from './business-read.ts'

/** 写操作表单字段定义；只描述控件与展示标签，不包含默认业务值。 */
export interface BusinessWriteField {
  readonly name: string
  readonly label: string
  readonly type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox'
  readonly required?: boolean
  readonly placeholder?: string
  readonly options?: readonly { readonly value: string; readonly label: string }[]
  readonly min?: number
  readonly step?: string
}

/** 写操作表单取值：文本字段为字符串，复选框为布尔值。 */
export type BusinessWriteValues = Readonly<Record<string, string | boolean>>

/** 一个可提交的业务写操作描述；执行与成功提示由容器统一处理。 */
export interface BusinessWriteAction {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly submitLabel: string
  readonly successText: string
  readonly note?: string
  readonly permission: string
  readonly path: string
  readonly method: 'POST' | 'PUT'
  readonly fields: readonly BusinessWriteField[]
  readonly initialValues?: BusinessWriteValues
  readonly buildBody: (values: BusinessWriteValues) => Readonly<Record<string, unknown>>
}

/** 业务写操作失败；status 供上层区分权限、校验与后台故障，message 可直接展示。 */
export class BusinessWriteError extends Error {
  constructor(readonly status: number, readonly userMessage: string) { super(userMessage) }
}

function failureMessage(status: number): string {
  if (status === 401) return '登录状态已失效，请重新登录后重试。'
  if (status === 403) return '当前账号没有该操作的权限，或权限信息无法核实。'
  if (status === 400 || status === 422) return '提交内容未通过校验，请检查后重试。'
  if (status === 409) return '当前业务状态已变化，请刷新后核对再提交。'
  if (status === 429) return '操作过于频繁，请稍后再试。'
  return '业务提交失败，请稍后重试。'
}

/**
 * 通过同源白名单代理提交一次业务写操作。
 * @param path - 云端业务接口路径。
 * @param method - 写操作方法，仅支持 POST 与 PUT。
 * @param body - 业务请求体。
 * @param signal - 可选取消信号。
 * @returns 后台返回的 data 字段。
 * @throws BusinessWriteError 登录失效、无权限、校验失败或后台失败。
 */
export async function writeBusinessResource(path: string, method: 'POST' | 'PUT',
  body: Readonly<Record<string, unknown>>, signal?: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new BusinessWriteError(401, failureMessage(401))
  const response = await fetch('/yuanshu-workbench/business-write', {
    method: 'POST', ...(signal === undefined ? {} : { signal }), cache: 'no-store',
    headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant, 'content-type': 'application/json' },
    body: JSON.stringify({ path, method, body }),
  })
  if (!sameRefreshedAccess(token, localStorage.getItem('workbench-client-token'))
    || tenant !== localStorage.getItem('yuanshu-active-tenant')) {
    throw new BusinessWriteError(409, '登录身份或租户已变化，请刷新页面后重试。')
  }
  const raw: unknown = await response.json().catch(() => undefined)
  if (!response.ok) {
    const message = businessObject(raw) && typeof raw.error === 'string' && raw.error.trim() !== ''
      ? raw.error.trim() : failureMessage(response.status)
    throw new BusinessWriteError(response.status, message)
  }
  if (!businessObject(raw) || !('data' in raw)) throw new BusinessWriteError(502, failureMessage(502))
  return raw.data
}

/**
 * 判断读取或写入错误是否属于权限受限。
 * @param error - 捕获到的异常。
 * @returns 属于登录失效或无权限时返回 true。
 */
export function isWriteDenied(error: unknown): boolean {
  return error instanceof BusinessWriteError ? error.status === 401 || error.status === 403
    : error instanceof BusinessReadError && (error.status === 401 || error.status === 403)
}

/**
 * 从表单取值构造请求体，跳过未填写的可选字段；文本框去掉首尾空白。
 * @param values - 表单字段值。
 * @param numericKeys - 需要转换为数字的字段名列表。
 * @returns 精简后的请求体。
 */
export function compactWriteBody(values: BusinessWriteValues, numericKeys: readonly string[] = []): Readonly<Record<string, unknown>> {
  const numbers = new Set(numericKeys)
  const body: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(values)) {
    if (typeof value === 'boolean') { body[key] = value; continue }
    const text = value.trim()
    if (text === '') continue
    if (numbers.has(key)) {
      const number = Number(text)
      if (Number.isFinite(number)) body[key] = number
      continue
    }
    body[key] = text
  }
  return body
}
