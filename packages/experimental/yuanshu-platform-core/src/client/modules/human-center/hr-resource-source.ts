/** 人力资源工作台单据读取：经同源授权代理读取 schema 与分页列表，不直连后台或数据库。 */
import { BusinessReadError, businessObject, queryBusinessResource } from '../../shared/business-read.ts'
import type { HrRecordPage, HrRecordQuery, HrRecordRow } from './hr-resource-model.ts'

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
    limit: String(query.pageSize),
  }
  if (query.status !== '') params.status = query.status
  const keyword = query.keyword.trim()
  if (keyword !== '') params.keyword = keyword
  const data = await queryBusinessResource('hr/{resource}', { ...params, resource }, signal)
  if (!businessObject(data) || !Array.isArray(data.items)) throw new Error('人力单据列表响应无效')
  const items = data.items.filter((row): row is HrRecordRow => businessObject(row))
  return { items, total: typeof data.total === 'number' ? data.total : undefined }
}
