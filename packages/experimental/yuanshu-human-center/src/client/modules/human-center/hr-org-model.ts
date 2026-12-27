/** 组织与编制领域模型：组织、岗位、职级目录的数据契约与展示模型；不依赖 React、网络或展示文案。 */
import type { OrganizationTree } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 组织数据块的读取状态；失败与权限受限不携带数据，避免把空列表当成真实结果。 */
export type HrOrgPartState =
  | { readonly state: 'ready'; readonly data: OrganizationTree }
  | { readonly state: 'denied' | 'failure'; readonly data: undefined }

/** 岗位与职级目录读取状态；失败与权限受限不携带数据。 */
export type HrOrgCatalogState<T> =
  | { readonly state: 'ready'; readonly data: T }
  | { readonly state: 'denied' | 'failure'; readonly data: undefined }

/** 组织与编制数据快照：三块目录独立记录状态，单块失败不影响其他目录展示。 */
export interface HrOrgSnapshot {
  readonly organization: HrOrgPartState
  readonly positions: HrOrgCatalogState<readonly HrOrgPosition[]>
  readonly jobGrades: HrOrgCatalogState<readonly HrOrgJobGrade[]>
}

/** 组织与编制业务域可跳转的目标：组织树、岗位与职级或岗位薪酬带宽台账。 */
export type HrOrgTarget = 'org-tree' | 'org-catalog' | 'ledger'

/** 标准岗位目录条目；只保留当前接口已声明的字段。 */
export interface HrOrgPosition {
  readonly id: string
  readonly name: string
  readonly code: string
  readonly description: string
  readonly sequence: string
}

/** 标准岗位新建与编辑表单输入；编码仅新建时提交，编辑时沿用原编码。 */
export interface HrOrgPositionDraft {
  readonly name: string
  readonly code: string
  readonly description: string
  readonly sequence: string
}

/** 职级目录条目；rank_order 是接口声明的排序等级。 */
export interface HrOrgJobGrade {
  readonly id: string
  readonly name: string
  readonly code: string
  readonly description: string
  readonly rankOrder: number | undefined
}

/** 组织树中的部门汇总行；启用人数按账号状态计算，不混入停用账号。 */
export interface HrOrgDepartmentRow {
  readonly id: number
  readonly name: string
  readonly code: string
  readonly leader: string
  readonly parentId: number
  readonly parentName: string
  readonly childCount: number
  readonly activeDirect: number
  readonly activeTotal: number
  readonly depth: number
}

/** 部门直属成员展示行；状态含义沿用组织成员接口的启用/停用账号口径。 */
export interface HrOrgMemberRow {
  readonly id: number
  readonly name: string
  readonly username: string
  readonly roles: string
  readonly statusLabel: string
  readonly statusTone: 'success' | 'muted'
  readonly created: string | undefined
}

/** 总览指标卡模型；缺数时由视图模型给出占位值与读取说明。 */
export interface HrOrgMetricCard {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly note: string
  readonly tone: 'accent' | 'neutral' | 'warn'
}

/** 组织与编制关注项模型；目标指向可下钻的办理视图或单据台账。 */
export interface HrOrgFocusItem {
  readonly key: string
  readonly label: string
  readonly value: string
  readonly note: string
  readonly tone: 'warn' | 'neutral'
  readonly actionLabel: string
  readonly target: HrOrgTarget
}

/** 组织结构健康度指标：层级、部门规模与未分配部门比例，均由组织树与启用账号派生。 */
export interface HrOrgHealthItem {
  readonly id: string
  readonly label: string
  readonly value: string
  readonly note: string
}

/** 组织与编制总览模型：指标、一级部门、组织健康度、关注项与待接入占位。 */
export interface HrOrgOverviewModel {
  readonly kpis: readonly HrOrgMetricCard[]
  readonly topDepartments: readonly HrOrgDepartmentRow[]
  readonly health: readonly HrOrgHealthItem[]
  readonly departmentNotice: string
  readonly focuses: readonly HrOrgFocusItem[]
  readonly partialUnavailable: boolean
}

/** 尚无正式接口的组织编制能力；仅作 C 类占位，不展示推算值。 */
export interface HrOrgPendingItem {
  readonly id: string
  readonly label: string
  readonly note: string
}
