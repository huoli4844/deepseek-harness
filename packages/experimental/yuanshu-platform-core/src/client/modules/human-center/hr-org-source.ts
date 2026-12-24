/** 组织与编制数据读取：复用组织树/成员接口与身份代理的岗位、职级目录，失败按数据块隔离。 */
import {
  fetchOrganizationTree, updateOrganizationMemberDepartment,
} from '../business-modules/organization-api.ts'
import type { OrganizationTree } from '../business-modules/organization-model.ts'
import type { HrOrgCatalogState, HrOrgJobGrade, HrOrgPartState, HrOrgPosition, HrOrgSnapshot } from './hr-org-model.ts'

const POSITIONS_PATH = '/yuanshu-workbench/identity/positions'
const JOB_GRADES_PATH = '/yuanshu-workbench/identity/job-grades'
const REQUEST_TIMEOUT_MS = 15_000

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function idText(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value)
  if (typeof value === 'string' && value !== '') return value
  return undefined
}

function rankOrder(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : undefined
  }
  return undefined
}

/** 从统一响应中提取目录数组：兼容 data 数组与 data.list/items 两种已返回形态。 */
function listFromBody(body: unknown): readonly unknown[] {
  const data = record(body)?.data ?? body
  if (Array.isArray(data)) return data
  const source = record(data)
  if (source !== undefined) {
    for (const key of ['list', 'items']) {
      const rows = source[key]
      if (Array.isArray(rows)) return rows
    }
  }
  throw new Error('Invalid YuanShu catalog payload')
}

/**
 * 解析岗位目录响应；缺名称或标识的条目被忽略，避免展示不完整记录。
 * @param body - 平台岗位目录响应体。
 * @returns 可展示的标准岗位列表。
 */
export function parseOrgPositions(body: unknown): readonly HrOrgPosition[] {
  return listFromBody(body).flatMap((entry) => {
    const row = record(entry)
    if (row === undefined) return []
    const id = idText(row.id)
    const name = text(row.name) || text(row.title) || text(row.position_name)
    if (id === undefined || name === '') return []
    return [{
      id,
      name,
      code: text(row.code),
      description: text(row.description),
      sequence: text(row.sequence),
    }]
  })
}

/**
 * 解析职级目录响应；保留接口给出的等级顺序，缺失时不补默认值。
 * @param body - 平台职级目录响应体。
 * @returns 可展示的职级列表。
 */
export function parseOrgJobGrades(body: unknown): readonly HrOrgJobGrade[] {
  return listFromBody(body).flatMap((entry) => {
    const row = record(entry)
    if (row === undefined) return []
    const id = idText(row.id)
    const name = text(row.name) || text(row.title) || text(row.grade_name)
    if (id === undefined || name === '') return []
    return [{
      id,
      name,
      code: text(row.code),
      description: text(row.description),
      rankOrder: rankOrder(row.rank_order),
    }]
  })
}

async function getCatalog(path: string, signal: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw Object.assign(new Error('YuanShu login required'), { status: 401 })
  const response = await fetch(path, {
    method: 'GET',
    headers: {
      authorization: `Bearer ${token}`,
      'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
      accept: 'application/json',
    },
    signal: AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]),
    cache: 'no-store',
  })
  if (!response.ok) throw Object.assign(new Error('YuanShu catalog request failed'), { status: response.status })
  const payload: unknown = await response.json()
  return payload
}

function failureState(error: unknown): 'denied' | 'failure' {
  const status: unknown = typeof error === 'object' && error !== null ? Reflect.get(error, 'status') : undefined
  return status === 401 || status === 403 ? 'denied' : 'failure'
}

async function organizationPart(signal: AbortSignal): Promise<HrOrgPartState> {
  try {
    return { state: 'ready', data: await fetchOrganizationTree(signal, true) }
  } catch (error) {
    if (signal.aborted) throw error
    return { state: failureState(error), data: undefined }
  }
}

async function catalogPart<T>(signal: AbortSignal, load: () => Promise<T>): Promise<HrOrgCatalogState<T>> {
  try {
    return { state: 'ready', data: await load() }
  } catch (error) {
    if (signal.aborted) throw error
    return { state: failureState(error), data: undefined }
  }
}

/**
 * 读取组织树与成员目录，供引用对账等只读视图把编号翻译为名称；读取失败时返回 undefined，不阻塞主数据。
 * @param signal - 请求取消信号。
 * @returns 组织树快照；失败或权限不足时为 undefined。
 */
export async function fetchHrOrgTree(signal: AbortSignal): Promise<OrganizationTree | undefined> {
  try {
    return await fetchOrganizationTree(signal, true)
  } catch (error) {
    if (signal.aborted) throw error
    return undefined
  }
}

/**
 * 将成员调整到目标部门；只调用部门字段更新接口，成功后由调用方刷新组织树本地快照。
 * @param memberId - 成员标识。
 * @param departmentId - 目标部门标识。
 * @param signal - 请求取消信号。
 */
export async function moveHrOrgMember(memberId: number, departmentId: number, signal: AbortSignal): Promise<void> {
  await updateOrganizationMemberDepartment(memberId, departmentId, signal)
}

/**
 * 并发读取组织树、成员、岗位与职级目录；单块权限不足或读取失败时仅标记该块状态。
 * @param signal - 请求取消信号。
 * @returns 组织与编制数据快照。
 */
export async function fetchHrOrgSnapshot(signal: AbortSignal): Promise<HrOrgSnapshot> {
  const [organization, positions, jobGrades] = await Promise.all([
    organizationPart(signal),
    catalogPart<readonly HrOrgPosition[]>(signal, async () =>
      parseOrgPositions(await getCatalog(POSITIONS_PATH, signal))),
    catalogPart<readonly HrOrgJobGrade[]>(signal, async () =>
      parseOrgJobGrades(await getCatalog(JOB_GRADES_PATH, signal))),
  ])
  return { organization, positions, jobGrades }
}
