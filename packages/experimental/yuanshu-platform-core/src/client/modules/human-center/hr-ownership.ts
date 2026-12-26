/** 人力待办个人归属匹配：只使用后台 schema 已声明的负责人/面试官字段，不按名称或编号猜测归属。 */
import { fieldDisplay, scalarText } from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'

/** 待办归属：mine 匹配当前员工，public 无归属字段或未指定负责人，other 明确由他人负责。 */
export type HrTodoOwnership = 'mine' | 'public' | 'other'

/** 单条单据的归属判定结果。 */
export interface HrOwnership {
  readonly ownership: HrTodoOwnership
  readonly ownerField: string | undefined
  readonly ownerLabel: string | undefined
}

/** 后台 schema 确认的负责人/面试官字段；其余单据暂无归属字段，继续作为岗位公共待办。 */
export const HR_OWNERSHIP_FIELDS: Readonly<Record<string, { readonly field: string; readonly label: string }>> = {
  'onboarding-tasks': { field: 'owner_user_id', label: '负责人' },
  'offboarding-tasks': { field: 'owner_user_id', label: '负责人' },
  'payroll-variance-tasks': { field: 'owner_user_id', label: '负责人' },
  interviews: { field: 'interviewer_user_id', label: '面试官' },
}

/**
 * 按资源声明的归属字段判断当前员工是否负责该单据。
 * @param resource - 人力单据资源标识。
 * @param schema - 该资源的后台 schema，用于把归属字段值翻译为展示标签。
 * @param row - 单据记录。
 * @param currentUserId - 当前登录员工标识；未就绪时全部按岗位公共待办处理。
 * @returns 归属类别、归属字段中文名与负责人展示值。
 */
export function hrOwnership(resource: string, schema: HrResourceSchema | undefined, row: HrRecordRow,
  currentUserId: number | undefined): HrOwnership {
  const definition = HR_OWNERSHIP_FIELDS[resource]
  if (definition === undefined) return { ownership: 'public', ownerField: undefined, ownerLabel: undefined }
  const raw = scalarText(row[definition.field])
  if (raw === undefined) {
    return { ownership: 'public', ownerField: definition.label, ownerLabel: undefined }
  }
  const ownerLabel = fieldDisplay(schema, row, definition.field) ?? `账号 #${raw}`
  if (currentUserId === undefined) {
    return { ownership: 'public', ownerField: definition.label, ownerLabel }
  }
  return {
    ownership: raw === String(currentUserId) ? 'mine' : 'other',
    ownerField: definition.label, ownerLabel,
  }
}
