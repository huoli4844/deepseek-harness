/** 人力单据只读数据模型：单据操作历史与员工引用对账。 */

/** 一条人力单据操作历史；字段来自 /hr/{resource}/history/{id} 响应。 */
export interface HrRecordHistoryEntry {
  readonly id?: string
  /** 操作类型原值，例如 CREATE、UPDATE。 */
  readonly actionCode: string
  readonly operatedAt?: string
  readonly operatedById?: string
  readonly previousStatus?: string
  readonly status?: string
}

/** 跨库孤儿员工引用：某业务表仍引用已不存在的员工主档。 */
export interface HrReferenceAuditOrphan {
  readonly table: string
  readonly employeeId?: number
  readonly count?: number
}

/** 员工主档与用户账号之间的部门或岗位不一致。 */
export interface HrReferenceAuditDrift {
  readonly userId?: number
  readonly memberDepartment?: number
  readonly userDepartment?: number
  readonly hasUserDrift: boolean
  readonly hasPositionDrift: boolean
}

/** 当前租户的员工引用对账结果；数组缺失时由数据层报错，不补零。 */
export interface HrReferenceAudit {
  readonly tenantId?: number
  readonly orphanReferences: readonly HrReferenceAuditOrphan[]
  readonly departmentDrifts: readonly HrReferenceAuditDrift[]
}
