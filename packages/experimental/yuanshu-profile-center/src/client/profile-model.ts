/**
 * 个人中心原始领域模型：身份基础资料、工作台档案、岗位目录、任职记录与权限快照。
 *
 * 只定义类型与稳定结构，不包含 React、网络请求或界面文案。
 */
import type { LoadResult } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 当前登录用户的角色摘要。 */
export interface RawIdentityRole {
  readonly id?: number | undefined
  readonly name: string
  readonly code?: string | undefined
}

/** `/yuanshu-workbench/identity/me` 的当前用户快照。 */
export interface RawIdentityMe {
  readonly id: number
  readonly username?: string | undefined
  readonly nickname?: string | undefined
  readonly roles: readonly RawIdentityRole[]
  readonly email?: string | undefined
  readonly phone?: string | undefined
  readonly createdAt?: string | undefined
}

/** `/yuanshu-workbench/identity/profile` 的工作台档案快照。 */
export interface RawIdentityProfile {
  readonly department?: string | undefined
  readonly position?: string | undefined
  readonly employeeNo?: string | undefined
  readonly supervisor?: string | undefined
  readonly email?: string | undefined
  readonly phone?: string | undefined
  readonly tenant?: string | undefined
  readonly workbenchName?: string | undefined
  readonly roleNames: readonly string[]
}

/** 岗位目录条目。 */
export interface RawPositionDefinition {
  readonly id: number
  readonly name?: string | undefined
  readonly description?: string | undefined
}

/** 用户任职记录；字段名已归一到视图模型需要的含义。 */
export interface RawPositionAssignment {
  readonly id: number
  readonly userId?: number | undefined
  readonly positionId?: number | undefined
  readonly positionName?: string | undefined
  readonly positionDescription?: string | undefined
  readonly status?: number | undefined
  readonly level?: string | undefined
  readonly category?: string | undefined
  readonly roleInProject?: string | undefined
  readonly startDate?: string | undefined
  readonly endDate?: string | undefined
  readonly isPrimary: boolean
}

/** 员工权限接口返回的角色条目。 */
export interface RawEmployeeRole {
  readonly id: number
  readonly name: string
  readonly code: string
}

/** `/yuanshu-workbench/employee-access` 返回的员工权限快照。 */
export interface RawEmployeeAccess {
  readonly userId: number
  readonly tenantId?: string | undefined
  readonly roles: readonly RawEmployeeRole[] | null
  readonly permissions: readonly string[] | null
}

/** 个人中心一次加载得到的各来源结果；任一来源失败只降级对应区域。 */
export interface ProfileSnapshot {
  readonly me: LoadResult<RawIdentityMe>
  readonly profile: LoadResult<RawIdentityProfile>
  readonly positions: LoadResult<readonly RawPositionDefinition[]>
  readonly assignments: LoadResult<readonly RawPositionAssignment[]>
  readonly access: LoadResult<RawEmployeeAccess>
  readonly loadedAt: number
}

/** 个人中心数据源契约；测试注入假实现，不依赖真实网络。 */
export interface ProfileSource {
  /**
   * 读取当前员工的身份、岗位与权限只读快照。
   * @param signal - 请求取消信号。
   * @returns 各来源独立降级后的快照。
   */
  load(signal: AbortSignal): Promise<ProfileSnapshot>
}
