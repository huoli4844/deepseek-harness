/** 离职人员名单视图模型：从员工生命周期、员工主档与离职单汇总离职人员与每日关注口径，不访问网络。 */
import {
  dateOnly, fieldDisplay, referenceLabel, rowId, sameId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'

/** 离职人员状态筛选项。 */
export type HrExitEmployeeStatus = 'all' | 'terminated' | 'resigning'

/** 一行离职人员记录；字段缺失时保留占位符，不补造姓名或日期。 */
export interface HrExitEmployeeRow {
  readonly key: string
  readonly name: string
  readonly employeeNo: string
  readonly department: string
  readonly position: string
  readonly employmentType: string
  readonly onboardDate: string
  readonly terminatedDate: string
  readonly statusValue: string
  readonly statusLabel: string
  readonly offboardingNo: string
  readonly offboardingStatus: string
  readonly offboardingKeyword: string
  readonly searchText: string
}

/** 离职人员汇总指标。 */
export interface HrExitEmployeeSummary {
  readonly total: number
  readonly terminated: number
  readonly resigning: number
  readonly monthly: number
}

const EXIT_STATUSES: ReadonlySet<string> = new Set(['TERMINATED', 'RESIGNING'])

function textOrDash(value: string | undefined): string {
  return value === undefined || value === '' ? '—' : value
}

function latestOffboarding(rows: readonly HrRecordRow[], employeeId: string | undefined): HrRecordRow | undefined {
  if (employeeId === undefined) return undefined
  const matched = rows.filter(row => sameId(row.employee_id, employeeId))
  if (matched.length === 0) return undefined
  return [...matched].sort((left, right) => {
    const leftDate = dateOnly(left.last_work_date) ?? ''
    const rightDate = dateOnly(right.last_work_date) ?? ''
    if (leftDate !== rightDate) return rightDate.localeCompare(leftDate)
    const leftId = Number(rowId(left) ?? 0)
    const rightId = Number(rowId(right) ?? 0)
    return Number.isFinite(leftId) && Number.isFinite(rightId) ? rightId - leftId : 0
  })[0]
}

/**
 * 把生命周期、员工主档与离职单合并为离职人员清单，按离职日期倒序排列。
 * @param lifecycleRows - 员工生命周期记录。
 * @param memberRows - 员工主档记录。
 * @param offboardingRows - 离职单记录。
 * @param schemaMap - 人力 schema 映射，用于字段与状态中文名。
 * @returns 已离职与离职办理中人员清单。
 */
export function hrExitEmployeeRows(
  lifecycleRows: readonly HrRecordRow[],
  memberRows: readonly HrRecordRow[],
  offboardingRows: readonly HrRecordRow[],
  schemaMap: Readonly<Record<string, HrResourceSchema>>,
): readonly HrExitEmployeeRow[] {
  const lifecycleSchema = schemaMap.lifecycle
  const memberSchema = schemaMap.members
  const offboardingSchema = schemaMap.offboardings
  const memberById = new Map<string, HrRecordRow>()
  for (const member of memberRows) {
    const id = rowId(member)
    if (id !== undefined) memberById.set(id, member)
  }
  return lifecycleRows.flatMap((row, index): readonly HrExitEmployeeRow[] => {
    const statusValue = statusRaw(lifecycleSchema, row) ?? ''
    if (!EXIT_STATUSES.has(statusValue)) return []
    const employeeId = scalarText(row.employee_id)
    const member = employeeId === undefined ? undefined : memberById.get(employeeId)
    const name = referenceLabel(row, 'employee_id')
      ?? (member === undefined ? undefined : fieldDisplay(memberSchema, member, 'nickname'))
      ?? (employeeId === undefined ? undefined : `员工 #${employeeId}`) ?? '—'
    const offboarding = latestOffboarding(offboardingRows, employeeId)
    const offboardingNo = offboarding === undefined
      ? '—' : textOrDash(fieldDisplay(offboardingSchema, offboarding, 'offboarding_no'))
    const offboardingStatus = offboarding === undefined
      ? '—' : textOrDash(statusText(offboardingSchema, offboarding))
    const terminatedDate = textOrDash(dateOnly(row.terminated_date))
    const rowValue: HrExitEmployeeRow = {
      key: rowId(row) ?? `lifecycle-${String(index)}`,
      name,
      employeeNo: textOrDash(member === undefined ? undefined : fieldDisplay(memberSchema, member, 'employee_no')),
      department: textOrDash(member === undefined ? undefined : fieldDisplay(memberSchema, member, 'department_name')),
      position: textOrDash(member === undefined ? undefined : fieldDisplay(memberSchema, member, 'position_name')),
      employmentType: textOrDash(fieldDisplay(lifecycleSchema, row, 'employment_type')),
      onboardDate: textOrDash(dateOnly(row.onboard_date)),
      terminatedDate,
      statusValue,
      statusLabel: textOrDash(statusText(lifecycleSchema, row)),
      offboardingNo,
      offboardingStatus,
      offboardingKeyword: offboarding === undefined ? '' : scalarText(offboarding.offboarding_no) ?? '',
      searchText: '',
    }
    return [{ ...rowValue, searchText: [name, rowValue.employeeNo, rowValue.department, rowValue.position, offboardingNo]
      .join(' ').toLowerCase() }]
  }).sort((left, right) => {
    if (left.terminatedDate !== right.terminatedDate) {
      if (left.terminatedDate === '—') return 1
      if (right.terminatedDate === '—') return -1
      return right.terminatedDate.localeCompare(left.terminatedDate)
    }
    return left.name.localeCompare(right.name, 'zh-CN')
  })
}

/**
 * 汇总离职人员指标：离职人员总数、已离职、离职办理中与本月离职。
 * @param rows - 离职人员清单。
 * @param today - 今天的 YYYY-MM-DD 文本，用于按月统计离职日期。
 * @returns 汇总指标。
 */
export function hrExitEmployeeSummary(rows: readonly HrExitEmployeeRow[], today: string): HrExitEmployeeSummary {
  const month = today.slice(0, 7)
  return {
    total: rows.length,
    terminated: rows.filter(row => row.statusValue === 'TERMINATED').length,
    resigning: rows.filter(row => row.statusValue === 'RESIGNING').length,
    monthly: rows.filter(row => row.statusValue === 'TERMINATED' && row.terminatedDate.startsWith(month)).length,
  }
}

/**
 * 按关键字与状态过滤离职人员清单；关键字匹配姓名、工号、部门、岗位与离职单号。
 * @param rows - 离职人员清单。
 * @param filter - 关键字与状态筛选条件。
 * @returns 符合条件的离职人员。
 */
export function filterHrExitEmployees(rows: readonly HrExitEmployeeRow[],
  filter: { readonly keyword: string; readonly status: HrExitEmployeeStatus }): readonly HrExitEmployeeRow[] {
  const keyword = filter.keyword.trim().toLowerCase()
  return rows.filter((row) => {
    if (filter.status === 'terminated' && row.statusValue !== 'TERMINATED') return false
    if (filter.status === 'resigning' && row.statusValue !== 'RESIGNING') return false
    return keyword === '' || row.searchText.includes(keyword)
  })
}
