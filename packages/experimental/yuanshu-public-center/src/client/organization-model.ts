/**
 * 组织架构原始领域模型：部门树、成员分页与成员查询参数。
 *
 * 只定义类型与稳定结构，不包含 React、网络请求或界面文案。
 */
import type { LoadResult } from './model.ts'

/** 部门树节点；仅保留页面展示与直属人数统计所需字段。 */
export interface RawDepartment {
  readonly id: number
  readonly name: string
  readonly parentId: number
  readonly leader?: string | undefined
  readonly status?: number | undefined
  readonly totalMembers?: number | undefined
  readonly children: readonly RawDepartment[]
}

/** 组织成员条目；不读取手机号、邮箱等敏感字段。 */
export interface RawOrganizationMember {
  readonly id: number
  readonly username?: string | undefined
  readonly nickname?: string | undefined
  readonly departmentId?: number | undefined
  readonly status?: number | undefined
  readonly roles: readonly string[]
}

/** 成员分页结果。 */
export interface RawMemberPage {
  readonly list: readonly RawOrganizationMember[]
  readonly page: number
  readonly pageSize: number
  readonly total: number
}

/** 成员列表查询参数；keyword 为空串表示不附带关键词，departmentId 指定时按部门及子部门过滤。 */
export interface OrganizationMemberQuery {
  readonly page: number
  readonly pageSize: number
  readonly keyword: string
  readonly departmentId?: number | undefined
}

/** 组织架构数据源契约；测试注入假实现，不依赖真实网络。 */
export interface OrganizationSource {
  /**
   * 读取当前租户可见的部门树。
   * @param signal - 请求取消信号。
   * @returns 部门树读取结果。
   */
  loadDepartments(signal: AbortSignal): Promise<LoadResult<readonly RawDepartment[]>>

  /**
   * 按后台分页与关键词读取成员列表。
   * @param query - 页码、每页条数与关键词。
   * @param signal - 请求取消信号。
   * @returns 成员分页读取结果。
   */
  loadMembers(query: OrganizationMemberQuery, signal: AbortSignal): Promise<LoadResult<RawMemberPage>>

  /**
   * 读取各部门直属成员数量；需要完整成员分页时不得返回部分统计。
   * @param signal - 请求取消信号。
   * @returns 部门标识到直属成员数的映射。
   */
  loadMemberCounts(signal: AbortSignal): Promise<LoadResult<ReadonlyMap<number, number>>>
}
