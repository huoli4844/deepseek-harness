/** 人力单据只读数据视图模型：把操作历史与引用对账转换为展示行，不访问网络。 */
import { formatBeijingDateTime } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { DepartmentNode, OrganizationTree } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HrRecordHistoryEntry, HrReferenceAudit } from './hr-audit-model.ts'
import type { HrResourceSchema } from './hr-resource-model.ts'

/** 引用对账名称目录：把用户与部门编号翻译成可读名称，缺失时回退编号标签。 */
export interface HrAuditDirectory {
  readonly userNames: ReadonlyMap<string, string>
  readonly departmentNames: ReadonlyMap<string, string>
}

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

function collectDepartments(nodes: readonly DepartmentNode[], names: Map<string, string>): void {
  for (const node of nodes) {
    if (node.name !== '') names.set(String(node.id), node.name)
    collectDepartments(node.children, names)
  }
}

/**
 * 从组织树提取引用对账所需的用户名与部门名目录；不可用时返回空目录，由展示回退编号标签。
 * @param tree - 组织树快照；缺省或读取失败时传 undefined。
 * @returns 用户名与部门名称映射。
 */
export function hrAuditDirectory(tree: OrganizationTree | undefined): HrAuditDirectory {
  const userNames = new Map<string, string>()
  const departmentNames = new Map<string, string>()
  if (tree === undefined) return { userNames, departmentNames }
  for (const member of tree.members) {
    const name = member.nickname.trim() || member.username.trim()
    if (name !== '') userNames.set(String(member.id), name)
  }
  collectDepartments(tree.departments, departmentNames)
  return { userNames, departmentNames }
}

function userText(id: number | undefined, directory: HrAuditDirectory | undefined): string {
  if (id === undefined) return '—'
  const name = directory?.userNames.get(String(id))
  return name === undefined ? `用户 #${String(id)}` : `${name}（#${String(id)}）`
}

function departmentText(id: number | undefined, directory: HrAuditDirectory | undefined): string {
  if (id === undefined) return '—'
  if (id === 0) return '未分配部门'
  return directory?.departmentNames.get(String(id)) ?? `部门 #${String(id)}`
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
    employee: entry.employeeId === undefined ? '—' : `员工 #${String(entry.employeeId)}`,
    count: entry.count === undefined ? '—' : String(entry.count),
  }))
}

/**
 * 把部门与岗位不一致记录转换为展示行；布尔标记直接显示是/否。
 * @param audit - 员工引用对账结果。
 * @param directory - 可选的用户名与部门名称目录，用于把编号翻译成可读名称。
 * @returns 部门与岗位不一致展示行。
 */
export function hrAuditDriftRows(audit: HrReferenceAudit, directory?: HrAuditDirectory): readonly HrAuditDriftRow[] {
  return audit.departmentDrifts.map((entry, index) => ({
    key: `${entry.userId === undefined ? 'unknown' : String(entry.userId)}-${String(index)}`,
    user: userText(entry.userId, directory),
    memberDepartment: departmentText(entry.memberDepartment, directory),
    userDepartment: departmentText(entry.userDepartment, directory),
    userDrift: entry.hasUserDrift ? '是' : '否',
    positionDrift: entry.hasPositionDrift ? '是' : '否',
  }))
}
