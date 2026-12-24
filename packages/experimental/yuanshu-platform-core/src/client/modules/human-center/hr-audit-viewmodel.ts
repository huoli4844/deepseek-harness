/** 人力单据只读数据视图模型：把操作历史与引用对账转换为展示行，不访问网络。 */
import { formatBeijingDateTime } from '../../shared/beijing-time.ts'
import type { HrRecordHistoryEntry, HrReferenceAudit } from './hr-audit-model.ts'
import type { HrResourceSchema } from './hr-resource-model.ts'

/** 操作历史展示行。 */
export interface HrHistoryViewRow {
  readonly key: string
  readonly action: string
  readonly operatedAt: string
  readonly operator?: string
  readonly statusChange?: string
}

/** 引用对账孤儿引用展示行。 */
export interface HrAuditOrphanRow {
  readonly key: string
  readonly table: string
  readonly employee: string
  readonly count: string
}

/** 引用对账部门/岗位不一致展示行。 */
export interface HrAuditDriftRow {
  readonly key: string
  readonly user: string
  readonly memberDepartment: string
  readonly userDepartment: string
  readonly userDrift: string
  readonly positionDrift: string
}

const ACTION_LABELS: Readonly<Record<string, string>> = {
  CREATE: '创建', UPDATE: '更新', DELETE: '删除',
}

function statusLabel(schema: HrResourceSchema | undefined, value: string | undefined): string | undefined {
  if (value === undefined || value === '') return undefined
  return schema?.statusLabels[value] ?? value
}

/**
 * 把历史记录转换为展示行；动作与状态未知时保留原始值，缺失时间或操作人时不补造。
 * @param entries - 后台返回的操作历史。
 * @param schema - 当前资源契约，用于翻译状态中文名。
 * @returns 可直接渲染的历史行。
 */
export function hrHistoryRows(entries: readonly HrRecordHistoryEntry[],
  schema: HrResourceSchema | undefined): readonly HrHistoryViewRow[] {
  return entries.map((entry, index) => {
    const previous = statusLabel(schema, entry.previousStatus)
    const current = statusLabel(schema, entry.status)
    const statusChange = previous !== undefined && current !== undefined
      ? `${previous} → ${current}` : current ?? previous
    return {
      key: entry.id ?? `${entry.actionCode}-${entry.operatedAt ?? String(index)}`,
      action: ACTION_LABELS[entry.actionCode] ?? entry.actionCode,
      operatedAt: entry.operatedAt === undefined ? '—'
        : formatBeijingDateTime(entry.operatedAt) ?? entry.operatedAt,
      ...(entry.operatedById === undefined ? {} : { operator: `操作人 #${entry.operatedById}` }),
      ...(statusChange === undefined ? {} : { statusChange }),
    }
  })
}

/**
 * 把孤儿引用转换为展示行，缺失的编号或计数保留占位符而非零。
 * @param audit - 员工引用对账结果。
 * @returns 孤儿引用展示行。
 */
export function hrAuditOrphanRows(audit: HrReferenceAudit): readonly HrAuditOrphanRow[] {
  return audit.orphanReferences.map((entry, index) => ({
    key: `${entry.table}-${entry.employeeId ?? 'unknown'}-${String(index)}`,
    table: entry.table,
    employee: entry.employeeId === undefined ? '—' : `#${String(entry.employeeId)}`,
    count: entry.count === undefined ? '—' : String(entry.count),
  }))
}

/**
 * 把部门与岗位不一致记录转换为展示行；布尔标记直接显示是/否。
 * @param audit - 员工引用对账结果。
 * @returns 部门与岗位不一致展示行。
 */
export function hrAuditDriftRows(audit: HrReferenceAudit): readonly HrAuditDriftRow[] {
  return audit.departmentDrifts.map((entry, index) => ({
    key: `${entry.userId === undefined ? 'unknown' : String(entry.userId)}-${String(index)}`,
    user: entry.userId === undefined ? '—' : `#${String(entry.userId)}`,
    memberDepartment: entry.memberDepartment === undefined ? '—' : String(entry.memberDepartment),
    userDepartment: entry.userDepartment === undefined ? '—' : String(entry.userDepartment),
    userDrift: entry.hasUserDrift ? '是' : '否',
    positionDrift: entry.hasPositionDrift ? '是' : '否',
  }))
}
