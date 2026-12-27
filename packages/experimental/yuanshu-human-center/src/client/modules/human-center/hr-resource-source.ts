/** 人力资源工作台单据读写：经同源授权代理读取契约与分页列表，并提交新增、更新与删除。 */
import { BusinessReadError, businessObject, queryBusinessResource } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { BusinessWriteError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { sameRefreshedAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HrFieldOption, HrRecordPage, HrRecordQuery, HrRecordRow } from './hr-resource-model.ts'

const HR_RESOURCE_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u
const HR_FIELD_PATTERN = /^[a-z][a-z0-9_]{0,63}$/u

function writeError(status: number, raw: unknown): BusinessWriteError {
  const message = businessObject(raw) && typeof raw.message === 'string' && raw.message.trim() !== ''
    ? raw.message.trim()
    : businessObject(raw) && typeof raw.error === 'string' && raw.error.trim() !== ''
      ? raw.error.trim()
      : status === 401 ? '登录状态已失效，请重新登录后重试。'
        : status === 403 ? '当前账号没有该人力单据的操作权限。'
          : status === 400 || status === 422 ? '提交内容未通过校验，请检查后重试。'
            : status === 409 ? '当前单据状态不允许该操作，请刷新后核对。'
              : status === 429 ? '操作过于频繁，请稍后再试。'
                : '人力单据操作失败，请稍后重试。'
  return new BusinessWriteError(status, message)
}

function credential(): { readonly token: string; readonly tenant: string } {
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new BusinessWriteError(401, writeError(401, undefined).message)
  return { token, tenant }
}

function sameCredential(token: string, tenant: string): boolean {
  return sameRefreshedAccess(token, localStorage.getItem('workbench-client-token'))
    && tenant === localStorage.getItem('yuanshu-active-tenant')
}

async function mutateHrRecord(
  resource: string, path: string, method: 'POST' | 'PUT' | 'DELETE', body: Readonly<Record<string, unknown>> | undefined,
  signal: AbortSignal,
): Promise<unknown> {
  if (!HR_RESOURCE_PATTERN.test(resource)) throw new BusinessWriteError(400, '人力单据资源标识无效。')
  const { token, tenant } = credential()
  const headers = new Headers({
    authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant, accept: 'application/json',
  })
  if (body !== undefined) headers.set('content-type', 'application/json')
  const response = await fetch(`/yuanshu-workbench/organization/hr-records/${resource}${path}`, {
    method, headers, signal, cache: 'no-store',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const raw: unknown = await response.json().catch(() => undefined)
  if (!sameCredential(token, tenant)) throw new BusinessWriteError(409, '登录身份或租户已变化，请刷新页面后重试。')
  if (!response.ok) throw writeError(response.status, raw)
  if (!businessObject(raw)) throw new BusinessWriteError(502, '人力单据操作失败，请稍后重试。')
  const code = raw.code
  if (code !== undefined && ![0, 200, 201, '0', '200', '201'].includes(code as number | string)) {
    throw writeError(typeof code === 'number' ? code : 502, raw)
  }
  return raw.data
}

/**
 * 新增人力单据记录。
 * @param resource - 单据资源标识。
 * @param body - 按字段契约构造的请求体。
 * @param signal - 请求取消信号。
 * @returns 后台返回的 data。
 */
export async function createHrRecord(resource: string, body: Readonly<Record<string, unknown>>, signal: AbortSignal): Promise<unknown> {
  return mutateHrRecord(resource, '', 'POST', body, signal)
}

/**
 * 更新人力单据记录，只提交变更字段。
 * @param resource - 单据资源标识。
 * @param id - 记录标识。
 * @param body - 需要更新的字段。
 * @param signal - 请求取消信号。
 * @returns 后台返回的 data。
 */
export async function updateHrRecord(
  resource: string, id: number | string, body: Readonly<Record<string, unknown>>, signal: AbortSignal,
): Promise<unknown> {
  return mutateHrRecord(resource, `/${encodeURIComponent(String(id))}`, 'PUT', body, signal)
}

/**
 * 删除人力单据记录。
 * @param resource - 单据资源标识。
 * @param id - 记录标识。
 * @param signal - 请求取消信号。
 * @returns 后台返回的 data。
 */
export async function deleteHrRecord(resource: string, id: number | string, signal: AbortSignal): Promise<unknown> {
  return mutateHrRecord(resource, `/${encodeURIComponent(String(id))}`, 'DELETE', undefined, signal)
}

/** 上传到元枢文件接口后的文件标识与名称。 */
export interface HrUploadedFile {
  readonly id: number
  readonly name: string
}

/**
 * 上传文件并返回后台文件标识，供人力单据的文件引用字段保存。
 * @param file - 浏览器选择的文件。
 * @param signal - 上传取消信号。
 * @returns 后台生成的文件标识与文件名。
 */
export async function uploadHrFile(file: File, signal: AbortSignal): Promise<HrUploadedFile> {
  const { token, tenant } = credential()
  const form = new FormData()
  form.append('file', file)
  const response = await fetch('/yuanshu-doclib/files/upload', {
    method: 'POST', signal, cache: 'no-store',
    headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant, accept: 'application/json' },
    body: form,
  })
  const raw: unknown = await response.json().catch(() => undefined)
  if (!sameCredential(token, tenant)) throw new BusinessWriteError(409, '登录身份或租户已变化，请刷新页面后重试。')
  if (!response.ok) throw writeError(response.status, raw)
  if (!businessObject(raw)) throw new BusinessWriteError(502, '文件上传失败，请稍后重试。')
  const code = raw.code
  if (code !== undefined && ![0, 200, 201, '0', '200', '201'].includes(code as number | string)) {
    throw writeError(typeof code === 'number' ? code : 502, raw)
  }
  const data = businessObject(raw.data) ? raw.data : undefined
  const rawId = data?.id ?? data?.file_id
  const id = typeof rawId === 'number' ? rawId : typeof rawId === 'string' && /^[1-9]\d*$/u.test(rawId) ? Number(rawId) : undefined
  if (id === undefined || !Number.isSafeInteger(id)) throw new BusinessWriteError(502, '文件上传失败，请稍后重试。')
  const name = data !== undefined && typeof data.name === 'string' && data.name.trim() !== '' ? data.name.trim() : file.name
  return { id, name }
}

/** 关联字段选项查询条件：关键字检索、上级字段值与编辑回显的已选值。 */
export interface HrFieldOptionQuery {
  readonly keyword?: string
  readonly parent?: string
  readonly selected?: string
}

/**
 * 读取关联字段的候选选项。
 * @param resource - 单据资源标识。
 * @param field - 关联字段名。
 * @param signal - 请求取消信号。
 * @param query - 可选的 keyword、parent 与 selected 查询条件。
 * @returns 候选值、展示标签与可回填的 facts。
 */
export async function fetchHrFieldOptions(resource: string, field: string, signal: AbortSignal,
  query: HrFieldOptionQuery = {}): Promise<readonly HrFieldOption[]> {
  if (!HR_RESOURCE_PATTERN.test(resource) || !HR_FIELD_PATTERN.test(field)) throw new BusinessReadError(400)
  const token = localStorage.getItem('workbench-client-token')
  const tenant = localStorage.getItem('yuanshu-active-tenant')
  if (!token || !tenant) throw new BusinessReadError(401)
  const params = new URLSearchParams()
  const keyword = query.keyword?.trim() ?? ''
  if (keyword !== '') params.set('keyword', keyword)
  if (query.parent !== undefined && query.parent !== '') params.set('parent', query.parent)
  if (query.selected !== undefined && query.selected !== '') params.set('selected', query.selected)
  const search = params.size > 0 ? `?${params.toString()}` : ''
  const response = await fetch(`/yuanshu-workbench/organization/hr-records/${resource}/options/${field}${search}`, {
    signal, cache: 'no-store', headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
  })
  if (!sameRefreshedAccess(token, localStorage.getItem('workbench-client-token'))
    || tenant !== localStorage.getItem('yuanshu-active-tenant')) {
    throw new BusinessReadError(409)
  }
  if (!response.ok) throw new BusinessReadError(response.status)
  const raw: unknown = await response.json()
  if (!businessObject(raw)) throw new Error('人力关联选项响应无效')
  const code = raw.code
  if (code !== undefined && ![0, 200, '0', '200'].includes(code as number | string)) throw new Error('人力关联选项响应无效')
  const data = raw.data
  const list = Array.isArray(data) ? data : businessObject(data) && Array.isArray(data.options) ? data.options : []
  const options: HrFieldOption[] = []
  for (const entry of list) {
    if (!businessObject(entry)) continue
    const value = entry.value
    if (typeof value !== 'string' && typeof value !== 'number') continue
    const text = String(value)
    const facts = businessObject(entry.facts) ? entry.facts : undefined
    options.push({
      value: text,
      label: typeof entry.label === 'string' && entry.label !== '' ? entry.label : text,
      ...(facts === undefined ? {} : { facts }),
    })
  }
  return options
}

/**
 * 读取人力资源工作台全部单据的表单契约集合；走组织架构代理以避开数据查询的响应大小上限。
 * @param signal - 本次页面加载的取消信号。
 * @returns 后台 data 字段，以资源标识为键。
 */
export async function fetchHrSchema(signal: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw new BusinessReadError(401)
  const tenant = localStorage.getItem('yuanshu-active-tenant') ?? ''
  const response = await fetch('/yuanshu-workbench/organization/hr-schema', {
    signal, cache: 'no-store',
    headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': tenant },
  })
  if (!response.ok) throw new BusinessReadError(response.status)
  const body: unknown = await response.json()
  if (!businessObject(body)) throw new Error('人力表单契约响应无效')
  const code = body.code
  if (code !== 0 && code !== 200) throw new Error('人力表单契约响应无效')
  const data = body.data
  if (data === undefined || data === null) throw new Error('人力表单契约缺少 data')
  return data
}

/**
 * 按资源读取当前账号可见的一页单据记录。
 * @param resource - 单据资源标识，例如 contracts。
 * @param query - 页码、每页数量、状态与关键字筛选。
 * @param signal - 本次查询的取消信号。
 * @returns 当前页记录与后台返回的总数；缺少 total 时保留 undefined。
 */
export async function fetchHrRecordPage(resource: string, query: HrRecordQuery, signal: AbortSignal): Promise<HrRecordPage> {
  const params: Record<string, string> = {
    page: String(query.page),
    page_size: String(query.pageSize),
  }
  if (query.status !== '') params.status = query.status
  const keyword = query.keyword.trim()
  if (keyword !== '') params.keyword = keyword
  const data = await queryBusinessResource('hr/{resource}', { ...params, resource }, signal)
  if (!businessObject(data) || !Array.isArray(data.items)) throw new Error('人力单据列表响应无效')
  const items = data.items.filter((row): row is HrRecordRow => businessObject(row))
  return { items, total: typeof data.total === 'number' ? data.total : undefined }
}
