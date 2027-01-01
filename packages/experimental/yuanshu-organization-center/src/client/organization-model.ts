/**
 * 组织架构原始领域模型：部门树、成员目录与查询参数。
 *
 * 只定义类型与稳定结构，不包含 React、网络请求或界面文案。
 */
import type { LoadResult } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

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

/** 组织成员条目；用于组织架构树节点与人员属性展示。 */
export interface RawOrganizationMember {
  readonly id: number
  readonly username?: string | undefined
  readonly nickname?: string | undefined
  readonly departmentId?: number | undefined
  readonly status?: number | undefined
  readonly roles: readonly string[]
  readonly email?: string | undefined
  readonly phone?: string | undefined
  readonly tenantUsername?: string | undefined
  /** 头像地址；只保留可用于图片展示的合法地址，缺省表示无头像。 */
  readonly avatar?: string | undefined
  readonly createdAt?: string | undefined
  readonly updatedAt?: string | undefined
}

/** 成员分页结果；数据层按页读取完整目录时使用。 */
export interface RawMemberPage {
  readonly list: readonly RawOrganizationMember[]
  readonly page: number
  readonly pageSize: number
  readonly total: number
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
   * 读取当前账号可见的全部组织成员，供组织树与人员属性展示使用。
   * @param signal - 请求取消信号。
   * @returns 完整成员目录读取结果；超过安全分页上限时按失败处理。
   */
  loadDirectory(signal: AbortSignal): Promise<LoadResult<readonly RawOrganizationMember[]>>
}
