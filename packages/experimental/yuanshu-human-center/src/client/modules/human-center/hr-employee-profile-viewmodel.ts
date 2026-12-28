/** 员工档案视图模型：按员工主档聚合生命周期、合同、试用、任职、变动与入职任务。 */
import {
  dateOnly, fieldDisplay, referenceLabel, rowId, scalarText, statusRaw, statusText, timestampText,
} from './hr-derived-utils.ts'
import { hrEmployeeProfileRisks, type HrProfileRisk } from './hr-employee-profile-risks.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'

/** 员工列表条目。 */
export interface HrEmployeeSummary {
  readonly key: string
  readonly name: string
  readonly employeeNo: string
  readonly department: string
  readonly position: string
  readonly status: string
  /** 生命周期或主档状态原值，用于员工状态筛选。 */
  readonly statusValue: string
}

/** 员工状态筛选项：原值过滤，中文标签展示。 */
export interface HrEmployeeStatusOption {
  readonly value: string
  readonly label: string
}

/** 员工部门筛选项。 */
export interface HrEmployeeDepartmentOption {
  readonly value: string
  readonly label: string
}

/** 员工列表筛选条件。 */
export interface HrEmployeeFilter {
  readonly keyword: string
  readonly status: string
  readonly department: string
}

/** 档案基本信息项。 */
export interface HrProfileField {
  readonly label: string
  readonly value: string
}

/** 档案关联单据行。 */
export interface HrProfileRecordRow {
  readonly key: string
  readonly fields: readonly HrProfileField[]
  readonly keyword: string
  /** 原始记录标识，供详情弹窗按标识定位缺少编号字段的单据。 */
  readonly recordId?: string | undefined
}

/** 档案内一组关联单据。 */
export interface HrProfileSection {
  readonly id: string
  readonly title: string
  readonly resource: string
  readonly empty: string
  readonly rows: readonly HrProfileRecordRow[]
}

/** 选中员工的完整 360 档案。 */
export interface HrEmployeeDetail {
  readonly key: string
  readonly name: string
  readonly status: string
  readonly basics: readonly HrProfileField[]
  readonly risks: readonly HrProfileRisk[]
  readonly sections: readonly HrProfileSection[]
}

/** 员工档案整体展示模型。 */
export interface HrEmployeeProfile {
  readonly employees: readonly HrEmployeeSummary[]
  readonly detail: HrEmployeeDetail | undefined
}

function labelOf(schema: HrResourceSchema | undefined, row: HrRecordRow, name: string): string {
  return fieldDisplay(schema, row, name) ?? referenceLabel(row, name) ?? '—'
}

function enumLabel(schema: HrResourceSchema | undefined, name: string, raw: unknown): string {
  const text = scalarText(raw)
  if (text === undefined) return '—'
  const field = schema?.fields.find(item => item.name === name)
  return field?.enumLabels[text] ?? text
}

function statusOf(schema: HrResourceSchema | undefined, row: HrRecordRow): string {
  return statusText(schema, row) ?? '—'
}

function memberStatusValue(memberSchema: HrResourceSchema | undefined, row: HrRecordRow): string {
  return scalarText(row.lifecycle_status) ?? statusRaw(memberSchema, row) ?? ''
}

function memberStatus(memberSchema: HrResourceSchema | undefined,
  lifecycleSchema: HrResourceSchema | undefined, row: HrRecordRow): string {
  const raw = scalarText(row.lifecycle_status)
  if (raw === undefined) return statusOf(memberSchema, row)
  return lifecycleSchema?.statusLabels[raw] ?? raw
}

const MEMBER_STATUS_ORDER = ['CANDIDATE', 'OFFERED', 'PENDING_ONBOARD', 'PROBATION', 'REGULAR', 'CHANGING',
  'RESIGNING', 'TERMINATED', 'CLOSED'] as const
/** 在职组合筛选值：覆盖试用、正式、变动中与离职办理中，用于首页“全部在职”下钻。 */
export const HR_ACTIVE_STATUS_GROUP = '__active__'
const ACTIVE_STATUSES: ReadonlySet<string> = new Set(['PROBATION', 'REGULAR', 'CHANGING', 'RESIGNING'])

/**
 * 构造员工状态下拉项：只列出当前数据中实际存在的状态原值，按生命周期顺序排列。
 * @param employees - 全部员工条目。
 * @returns 状态下拉选项。
 */
export function hrEmployeeStatusOptions(employees: readonly HrEmployeeSummary[]): readonly HrEmployeeStatusOption[] {
  const labels = new Map<string, string>()
  for (const employee of employees) {
    if (employee.statusValue !== '' && !labels.has(employee.statusValue)) labels.set(employee.statusValue, employee.status)
  }
  const orderOf = (value: string): number => {
    const index = MEMBER_STATUS_ORDER.findIndex(item => item === value)
    return index === -1 ? MEMBER_STATUS_ORDER.length : index
  }
  const options = [...labels.entries()]
    .sort((left, right) => orderOf(left[0]) - orderOf(right[0]) || left[1].localeCompare(right[1], 'zh-CN'))
    .map(([value, label]) => ({ value, label }))
  return [...labels.keys()].some(value => ACTIVE_STATUSES.has(value))
    ? [{ value: HR_ACTIVE_STATUS_GROUP, label: '全部在职' }, ...options] : options
}

/**
 * 构造部门下拉项：列出实际出现的部门名称；缺失部门归为“未填写部门”项。
 * @param employees - 全部员工条目。
 * @returns 部门下拉选项。
 */
export function hrEmployeeDepartmentOptions(employees: readonly HrEmployeeSummary[]): readonly HrEmployeeDepartmentOption[] {
  const names = new Set<string>()
  let hasMissing = false
  for (const employee of employees) {
    if (employee.department === '—') hasMissing = true
    else names.add(employee.department)
  }
  const options = [...names].sort((left, right) => left.localeCompare(right, 'zh-CN'))
    .map(name => ({ value: name, label: name }))
  return hasMissing ? [...options, { value: '—', label: '未填写部门' }] : options
}

/**
 * 按关键字、状态与部门筛选员工列表；关键字匹配姓名、工号、部门或岗位。
 * @param employees - 全部员工条目。
 * @param filter - 关键字、状态原值与部门名称筛选条件；空字符串表示不限。
 * @returns 符合条件的员工条目。
 */
export function filterHrEmployees(employees: readonly HrEmployeeSummary[],
  filter: HrEmployeeFilter): readonly HrEmployeeSummary[] {
  const keyword = filter.keyword.trim().toLowerCase()
  return employees.filter((employee) => {
    if (filter.status === HR_ACTIVE_STATUS_GROUP) {
      if (!ACTIVE_STATUSES.has(employee.statusValue)) return false
    } else if (filter.status !== '' && employee.statusValue !== filter.status) return false
    if (filter.department !== '' && employee.department !== filter.department) return false
    return keyword === '' || employee.name.toLowerCase().includes(keyword)
      || employee.employeeNo.toLowerCase().includes(keyword)
      || employee.department.toLowerCase().includes(keyword)
      || employee.position.toLowerCase().includes(keyword)
  })
}

function profileSections(employeeKey: string, rows: Readonly<Record<string, readonly HrRecordRow[]>>,
  schemaMap: Readonly<Record<string, HrResourceSchema>>): readonly HrProfileSection[] {
  const rowsFor = (resource: string): readonly HrRecordRow[] =>
    (rows[resource] ?? []).filter(row => scalarText(row.employee_id) === employeeKey)
  const contracts: HrProfileSection = {
    id: 'contracts', title: '劳动合同', resource: 'contracts', empty: '暂无劳动合同记录。',
    rows: rowsFor('contracts').map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: scalarText(row.contract_no) ?? '',
      fields: [
        { label: '合同编号', value: labelOf(schemaMap.contracts, row, 'contract_no') },
        { label: '合同类型', value: enumLabel(schemaMap.contracts, 'contract_type', row.contract_type) },
        { label: '起始日', value: dateOnly(row.start_date) ?? '—' },
        { label: '到期日', value: dateOnly(row.end_date) ?? '—' },
        { label: '状态', value: statusOf(schemaMap.contracts, row) },
      ],
    })),
  }
  const probation: HrProfileSection = {
    id: 'probation', title: '试用评估', resource: 'probation-reviews', empty: '暂无试用评估记录。',
    rows: rowsFor('probation-reviews').map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: scalarText(row.review_no) ?? '',
      fields: [
        { label: '评估编号', value: labelOf(schemaMap['probation-reviews'], row, 'review_no') },
        { label: '截止日期', value: dateOnly(row.due_date) ?? '—' },
        { label: '评估日期', value: dateOnly(row.review_date) ?? '—' },
        { label: '状态', value: statusOf(schemaMap['probation-reviews'], row) },
      ],
    })),
  }
  const assignments: HrProfileSection = {
    id: 'assignments', title: '任职记录', resource: 'assignments', empty: '暂无任职记录。',
    rows: rowsFor('assignments').map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: scalarText(row.assignment_code) ?? '',
      fields: [
        { label: '任职类型', value: enumLabel(schemaMap.assignments, 'assignment_type', row.assignment_type) },
        { label: '部门', value: labelOf(schemaMap.assignments, row, 'department_id') },
        { label: '岗位', value: labelOf(schemaMap.assignments, row, 'position_id') },
        { label: '生效日期', value: dateOnly(row.effective_from) ?? '—' },
        { label: '失效日期', value: dateOnly(row.effective_to) ?? '—' },
        { label: '状态', value: statusOf(schemaMap.assignments, row) },
      ],
    })),
  }
  const changes: HrProfileSection = {
    id: 'changes', title: '员工变动', resource: 'employee-changes', empty: '暂无员工变动记录。',
    rows: rowsFor('employee-changes').map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: scalarText(row.change_no) ?? '',
      fields: [
        { label: '变动编号', value: labelOf(schemaMap['employee-changes'], row, 'change_no') },
        { label: '变动类型', value: enumLabel(schemaMap['employee-changes'], 'change_type', row.change_type) },
        { label: '生效日期', value: dateOnly(row.effective_date) ?? '—' },
        { label: '审批状态', value: statusOf(schemaMap['employee-changes'], row) },
      ],
    })),
  }
  const onboarding: HrProfileSection = {
    id: 'onboarding', title: '入职任务', resource: 'onboarding-tasks', empty: '暂无入职任务。',
    rows: rowsFor('onboarding-tasks').map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: scalarText(row.task_no) ?? '',
      fields: [
        { label: '任务编号', value: labelOf(schemaMap['onboarding-tasks'], row, 'task_no') },
        { label: '任务名称', value: labelOf(schemaMap['onboarding-tasks'], row, 'task_title') },
        { label: '截止日期', value: dateOnly(row.due_date) ?? '—' },
        { label: '状态', value: statusOf(schemaMap['onboarding-tasks'], row) },
      ],
    })),
  }
  const offersRows = rowsFor('offers')
  const offerIds = new Set(offersRows.map(row => scalarText(row.id)).filter((value): value is string => value !== undefined))
  const offerRows = (resource: string): readonly HrRecordRow[] =>
    (rows[resource] ?? []).filter((row) => {
      const offerId = scalarText(row.offer_id)
      return offerId !== undefined && offerIds.has(offerId)
    })
  const offers: HrProfileSection = {
    id: 'offers', title: '录用记录', resource: 'offers', empty: '暂无录用记录。',
    rows: offersRows.map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: scalarText(row.offer_no) ?? '',
      fields: [
        { label: '录用单号', value: labelOf(schemaMap.offers, row, 'offer_no') },
        { label: '岗位', value: labelOf(schemaMap.offers, row, 'position_id') },
        { label: '计划到岗', value: dateOnly(row.planned_start_date) ?? '—' },
        { label: '状态', value: statusOf(schemaMap.offers, row) },
      ],
    })),
  }
  const onboardingVerifications: HrProfileSection = {
    id: 'onboarding-verifications', title: '入职材料核验', resource: 'onboarding-verifications', empty: '暂无入职材料核验记录。',
    rows: offerRows('onboarding-verifications').map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: '',
      fields: [
        { label: '材料类型', value: labelOf(schemaMap['onboarding-verifications'], row, 'material_type') },
        { label: '核验材料', value: labelOf(schemaMap['onboarding-verifications'], row, 'attachment_file_id') },
        { label: '核验说明', value: labelOf(schemaMap['onboarding-verifications'], row, 'verification_note') },
        { label: '状态', value: statusOf(schemaMap['onboarding-verifications'], row) },
      ],
    })),
  }
  const medicalChecks: HrProfileSection = {
    id: 'medical-checks', title: '录用体检', resource: 'medical-checks', empty: '暂无录用体检记录。',
    rows: offerRows('medical-checks').map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: '',
      fields: [
        { label: '体检机构', value: labelOf(schemaMap['medical-checks'], row, 'medical_provider') },
        { label: '预约时间', value: timestampText(row.appointment_at) ?? '—' },
        { label: '体检结论', value: labelOf(schemaMap['medical-checks'], row, 'result_code') },
        { label: '状态', value: statusOf(schemaMap['medical-checks'], row) },
      ],
    })),
  }
  const backgroundChecks: HrProfileSection = {
    id: 'background-checks', title: '背景调查', resource: 'background-checks', empty: '暂无背景调查记录。',
    rows: offerRows('background-checks').map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: '',
      fields: [
        { label: '背调状态', value: statusOf(schemaMap['background-checks'], row) },
        { label: '授权文件', value: labelOf(schemaMap['background-checks'], row, 'consent_file_id') },
        { label: '授权时间', value: timestampText(row.consent_at) ?? '—' },
        { label: '核实结论', value: labelOf(schemaMap['background-checks'], row, 'verification_note') },
      ],
    })),
  }
  const offboardingsRows = rowsFor('offboardings')
  const offboardingIds = new Set(offboardingsRows.map(row => scalarText(row.id)).filter((value): value is string => value !== undefined))
  const offboardings: HrProfileSection = {
    id: 'offboardings', title: '离职记录', resource: 'offboardings', empty: '暂无离职记录。',
    rows: offboardingsRows.map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: scalarText(row.offboarding_no) ?? '',
      fields: [
        { label: '离职单号', value: labelOf(schemaMap.offboardings, row, 'offboarding_no') },
        { label: '离职类型', value: enumLabel(schemaMap.offboardings, 'offboarding_type', row.offboarding_type) },
        { label: '申请日期', value: dateOnly(row.applied_at) ?? '—' },
        { label: '最后工作日', value: dateOnly(row.last_work_date) ?? '—' },
        { label: '权限回收', value: enumLabel(schemaMap.offboardings, 'permission_revoke_status', row.permission_revoke_status) },
        { label: '结算状态', value: enumLabel(schemaMap.offboardings, 'settlement_status', row.settlement_status) },
        { label: '状态', value: statusOf(schemaMap.offboardings, row) },
      ],
    })),
  }
  const handover: HrProfileSection = {
    id: 'handover', title: '离职交接', resource: 'offboarding-tasks', empty: '暂无离职交接任务。',
    rows: (rows['offboarding-tasks'] ?? []).filter((row) => {
      const id = scalarText(row.offboarding_id)
      return id !== undefined && offboardingIds.has(id)
    }).map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: scalarText(row.task_no) ?? '',
      fields: [
        { label: '任务编号', value: labelOf(schemaMap['offboarding-tasks'], row, 'task_no') },
        { label: '任务类型', value: labelOf(schemaMap['offboarding-tasks'], row, 'task_type') },
        { label: '截止日期', value: dateOnly(row.due_date) ?? '—' },
        { label: '状态', value: statusOf(schemaMap['offboarding-tasks'], row) },
      ],
    })),
  }
  const performance: HrProfileSection = {
    id: 'performance', title: '绩效结果', resource: 'performance-results', empty: '暂无绩效结果。',
    rows: rowsFor('performance-results').map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: '',
      fields: [
        { label: '绩效周期', value: labelOf(schemaMap['performance-results'], row, 'cycle_id') },
        { label: '校准分', value: scalarText(row.calibration_score) ?? '—' },
        { label: '绩效系数', value: scalarText(row.coefficient) ?? '—' },
        { label: '一票否决', value: scalarText(row.veto_flag) ?? '—' },
        { label: '状态', value: statusOf(schemaMap['performance-results'], row) },
        { label: '反馈时间', value: dateOnly(row.feedback_at) ?? '—' },
      ],
    })),
  }
  const training: HrProfileSection = {
    id: 'training', title: '培训记录', resource: 'training-records', empty: '暂无培训记录。',
    rows: rowsFor('training-records').map((row, index) => ({
      key: rowId(row) ?? String(index),
      recordId: rowId(row),
      keyword: '',
      fields: [
        { label: '培训指派', value: labelOf(schemaMap['training-records'], row, 'assignment_id') },
        { label: '成绩', value: scalarText(row.score) ?? '—' },
        { label: '证书到期', value: dateOnly(row.certificate_expires_at) ?? '—' },
        { label: '状态', value: statusOf(schemaMap['training-records'], row) },
      ],
    })),
  }
  return [contracts, probation, assignments, changes, onboarding, offers, onboardingVerifications, medicalChecks,
    backgroundChecks, offboardings, handover, performance, training]
}

/**
 * 生成员工档案列表与选中员工的 360 详情；缺失的关联数据按空分节呈现，不补造字段。
 * @param rows - 各资源已读取的全部记录。
 * @param schemaMap - 人力 schema 映射，用于字段与状态中文名。
 * @param selectedKey - 当前选中的员工主键；缺省时展示列表首项。
 * @param today - 今天的北京时间日期 YYYY-MM-DD，用于计算风险与到期天数。
 * @returns 员工列表与选中员工详情。
 */
export function hrEmployeeProfileView(
  rows: Readonly<Record<string, readonly HrRecordRow[]>>,
  schemaMap: Readonly<Record<string, HrResourceSchema>>,
  selectedKey: string | undefined,
  today: string = new Date().toISOString().slice(0, 10),
): HrEmployeeProfile {
  const memberSchema = schemaMap.members
  const lifecycleSchema = schemaMap.lifecycle
  const memberRows = rows.members ?? []
  const employees: HrEmployeeSummary[] = memberRows.flatMap((row) => {
    const key = rowId(row)
    if (key === undefined) return []
    const name = fieldDisplay(memberSchema, row, 'nickname') ?? fieldDisplay(memberSchema, row, 'employee_no')
      ?? `员工 #${key}`
    return [{
      key,
      name,
      employeeNo: labelOf(memberSchema, row, 'employee_no'),
      department: labelOf(memberSchema, row, 'department_name'),
      position: labelOf(memberSchema, row, 'position_name'),
      status: memberStatus(memberSchema, lifecycleSchema, row),
      statusValue: memberStatusValue(memberSchema, row),
    }]
  }).sort((left, right) => left.name.localeCompare(right.name, 'zh-CN'))
  const active = employees.find(item => item.key === selectedKey) ?? employees[0]
  if (active === undefined) return { employees, detail: undefined }
  const member = memberRows.find(row => rowId(row) === active.key)
  const serviceYears = scalarText(member?.service_years)
  const basics: HrProfileField[] = member === undefined ? [] : [
    { label: '姓名', value: active.name },
    { label: '工号', value: labelOf(memberSchema, member, 'employee_no') },
    { label: '当前部门', value: active.department },
    { label: '岗位', value: labelOf(memberSchema, member, 'position_name') },
    { label: '入职日期', value: dateOnly(member.joined_on) ?? '—' },
    { label: '司龄', value: serviceYears === undefined ? '—' : `${serviceYears} 年` },
    { label: '用工类型', value: enumLabel(memberSchema, 'employment_type', member.employment_type) },
    { label: '直属上级工号', value: labelOf(memberSchema, member, 'supervisor_employee_no') },
    { label: '生命周期状态', value: active.status },
  ]
  return {
    employees,
    detail: {
      key: active.key,
      name: active.name,
      status: active.status,
      basics,
      risks: hrEmployeeProfileRisks(active.key, rows, schemaMap, today),
      sections: profileSections(active.key, rows, schemaMap),
    },
  }
}
