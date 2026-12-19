/**
 * 我的工作原始领域模型：岗位范围、每日简报、工作台风险任务与里程碑投影。
 *
 * 只定义类型与稳定字面量，不包含 React、网络请求、数据映射或界面文案。
 */
import type { LoadResult } from './model.ts'

/** 快捷入口可跳转的业务主面板标识。 */
export type MyWorkPanelId =
  | 'yuanshu-procurement-center'
  | 'yuanshu-material-center'
  | 'yuanshu-quality-center'
  | 'yuanshu-finance-center'
  | 'yuanshu-human-center'
  | 'yuanshu-project-management'
  | 'yuanshu-executive-center'

/** 岗位档案中的单个生效岗位与数据范围。 */
export interface RawMyWorkRole {
  readonly name: string
  readonly code?: string | undefined
  readonly scopeType?: string | undefined
  readonly department?: string | undefined
  readonly projectCount?: number | undefined
  readonly projectCodes: readonly string[]
}

/** 岗位与范围档案投影。 */
export interface RawMyWorkProfile {
  readonly workbenchName?: string | undefined
  readonly tenantName?: string | undefined
  readonly roles: readonly RawMyWorkRole[]
  readonly capabilities?: readonly string[] | undefined
}

/** 宿主工作台投影中的通用两列记录。 */
export interface RawHomeRow {
  readonly title: string
  readonly detail: string
}

/** 宿主 `/yuanshu-workbench/home` 的行投影。 */
export interface RawHomeRows {
  readonly name: string
  readonly rows: readonly RawHomeRow[]
}

/** 宿主工作台风险或任务项。 */
export interface RawWorkItem {
  readonly kind: 'risk' | 'task'
  readonly id: number
  readonly title: string
  readonly code?: string | undefined
  readonly project?: string | undefined
  readonly owner?: string | undefined
  readonly deadline?: string | undefined
  readonly status?: string | undefined
}

/** 宿主工作台风险与任务投影。 */
export interface RawWorkItems {
  readonly name: string
  readonly items: readonly RawWorkItem[]
}

/** 我的工作一次加载得到的各来源结果，任一来源失败只降级对应区域。 */
export interface MyWorkSnapshot {
  readonly profile: LoadResult<RawMyWorkProfile>
  readonly briefing: LoadResult<RawHomeRows>
  readonly items: LoadResult<RawWorkItems>
  readonly milestones: LoadResult<RawHomeRows>
  readonly loadedAt: number
}

/** 我的工作数据源契约；测试注入假实现，不依赖真实网络。 */
export interface MyWorkSource {
  /**
   * 读取当前员工授权范围内的我的工作数据。
   * @param signal - 请求取消信号。
   * @returns 各来源独立降级后的快照。
   */
  load(signal: AbortSignal): Promise<MyWorkSnapshot>
}
