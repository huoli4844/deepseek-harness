/** 人力单据只读数据源：读取单据操作历史与员工引用对账，只走工作台同源代理。 */
import { BusinessReadError, businessObject } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { readHrReadonlyData } from './hr-readonly-source.ts'
import type {
  HrRecordHistoryEntry, HrReferenceAudit, HrReferenceAuditDrift, HrReferenceAuditOrphan,
} from './hr-audit-model.ts'

const HR_RESOURCE_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u
const POSITIVE_ID_PATTERN = /^[1-9]\d*$/u

function optionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function optionalText(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

/**
 * 读取指定人力单据的操作历史；后台未提供或失败时由调用方展示读取状态。
 * @param resource - 单据资源标识。
 * @param recordId - 单据主键。
 * @param signal - 请求取消信号。
 * @returns 按后台返回顺序排列的操作记录。
 */
export async function fetchHrRecordHistory(resource: string, recordId: number | string,
  signal: AbortSignal): Promise<readonly HrRecordHistoryEntry[]> {
  const id = String(recordId)
  if (!HR_RESOURCE_PATTERN.test(resource) || !POSITIVE_ID_PATTERN.test(id)) throw new BusinessReadError(400)
  const data = await readHrReadonlyData(`/yuanshu-workbench/organization/hr-records/${resource}/history/${id}`, signal)
  if (!Array.isArray(data)) throw new Error('人力单据历史响应无效')
  return data.flatMap((entry): readonly HrRecordHistoryEntry[] => {
    if (!businessObject(entry)) return []
    const actionCode = optionalText(entry.action_code)
    if (actionCode === undefined) return []
    const id = optionalText(entry.id)
    const operatedAt = optionalText(entry.operated_at)
    const operatedById = optionalText(entry.operated_by)
    const previousStatus = optionalText(entry.previous_status)
    const status = optionalText(entry.status)
    return [{
      actionCode,
      ...(id === undefined ? {} : { id }),
      ...(operatedAt === undefined ? {} : { operatedAt }),
      ...(operatedById === undefined ? {} : { operatedById }),
      ...(previousStatus === undefined ? {} : { previousStatus }),
      ...(status === undefined ? {} : { status }),
    }]
  })
}

/**
 * 读取本租户员工引用对账结果：跨库孤儿引用与主部门/岗位不一致。
 * @param signal - 请求取消信号。
 * @returns 已校验的对账数据；数组字段缺失时抛出响应无效错误。
 */
export async function fetchHrReferenceAudit(signal: AbortSignal): Promise<HrReferenceAudit> {
  const data = await readHrReadonlyData('/yuanshu-workbench/organization/hr-records/reference-audit', signal)
  if (!businessObject(data) || !Array.isArray(data.orphan_references) || !Array.isArray(data.department_drift)) {
    throw new Error('员工引用对账响应无效')
  }
  const orphanReferences = data.orphan_references.flatMap((entry): readonly HrReferenceAuditOrphan[] => {
    if (!businessObject(entry) || typeof entry.table !== 'string' || entry.table === '') return []
    const employeeId = optionalNumber(entry.employee_id)
    const count = optionalNumber(entry.count)
    return [{
      table: entry.table,
      ...(employeeId === undefined ? {} : { employeeId }),
      ...(count === undefined ? {} : { count }),
    }]
  })
  const departmentDrifts = data.department_drift.flatMap((entry): readonly HrReferenceAuditDrift[] => {
    if (!businessObject(entry)) return []
    const userId = optionalNumber(entry.user_id)
    const memberDepartment = optionalNumber(entry.member_department)
    const userDepartment = optionalNumber(entry.user_department)
    return [{
      hasUserDrift: entry.has_user_drift === 1 || entry.has_user_drift === true,
      hasPositionDrift: entry.has_position_drift === 1 || entry.has_position_drift === true,
      ...(userId === undefined ? {} : { userId }),
      ...(memberDepartment === undefined ? {} : { memberDepartment }),
      ...(userDepartment === undefined ? {} : { userDepartment }),
    }]
  })
  const tenantId = optionalNumber(data.tenant_id)
  return { ...(tenantId === undefined ? {} : { tenantId }), orphanReferences, departmentDrifts }
}
