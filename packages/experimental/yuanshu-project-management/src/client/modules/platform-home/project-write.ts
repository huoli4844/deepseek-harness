/**
 * 项目专题写操作入口：为任务、风险、变更与门禁构造已确认字段、二次确认动作和请求体。
 * 只读取传入的后台记录与字典，不发起请求、不依赖 React 或展示组件。
 */
import { compactWriteBody, type BusinessWriteAction, type BusinessWriteField, type BusinessWriteValues } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectRecord } from './project-detail-model.ts'
import type { ManagementResource, ProjectDictionaries } from './project-management-model.ts'
import { field } from './project-detail-viewmodel.ts'

/** 可提交更新的项目资源及对应后台权限编码。 */
export const PROJECT_WRITE_PERMISSIONS = {
  tasks: 'shaoshi.business.project.tasks:update',
  risks: 'shaoshi.business.project.risks:update',
  changes: 'shaoshi.business.project.changes:update',
  gates: 'shaoshi.business.project.gates:update',
  milestones: 'shaoshi.business.project.milestones:update',
  deliveries: 'shaoshi.business.service.deliveries:update',
  acceptances: 'shaoshi.business.service.acceptances:update',
} as const

/** 支持写入的项目资源。 */
export type ProjectWriteResource = keyof typeof PROJECT_WRITE_PERMISSIONS

/** 项目记录行内更新按钮文案。 */
export const PROJECT_WRITE_LABELS: Readonly<Record<ProjectWriteResource, string>> = {
  tasks: '更新任务', risks: '更新风险', changes: '处理变更', gates: '更新门禁',
  milestones: '更新里程碑', deliveries: '更新交付', acceptances: '更新验收',
}

/** 支持新建动作的项目资源及对应后台权限编码。 */
export const PROJECT_CREATE_PERMISSIONS = {
  tasks: 'shaoshi.business.project.tasks:create',
  risks: 'shaoshi.business.project.risks:create',
  changes: 'shaoshi.business.project.changes:create',
  gates: 'shaoshi.business.project.gates:create',
  milestones: 'shaoshi.business.project.milestones:create',
  deliveries: 'shaoshi.business.service.deliveries:create',
  acceptances: 'shaoshi.business.service.acceptances:create',
} as const

/** 支持新建动作的项目资源。 */
export type ProjectCreateResource = keyof typeof PROJECT_CREATE_PERMISSIONS

/** 项目记录新建按钮文案。 */
export const PROJECT_CREATE_LABELS: Readonly<Record<ProjectCreateResource, string>> = {
  tasks: '新增任务', risks: '新增风险', changes: '新增变更', gates: '新增门禁',
  milestones: '新增里程碑', deliveries: '新增交付', acceptances: '新增验收',
}

/** 单条记录能否更新：可执行动作或不可更新的具体原因。 */
export type ProjectWriteAvailability =
  | { readonly action: BusinessWriteAction }
  | { readonly reason: string }

/** 必填文本字段规则。 */
export interface RequiredRule {
  readonly key: string
  readonly label: string
}

/** 数值字段校验规则。 */
export interface NumericRule {
  readonly key: string
  readonly label: string
  readonly integer?: boolean
  readonly minimum?: number
}

// 与宿主写代理白名单的项目编码约束保持一致，避免拼出会被拒绝的路径。
const PROJECT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u

/**
 * 判断资源是否具有当前已确认的更新接口。
 * @param resource - 项目专题资源。
 * @returns 属于任务、风险、变更、门禁、里程碑或交付时返回 true。
 */
export function isProjectWriteResource(resource: ManagementResource): resource is ProjectWriteResource {
  return resource in PROJECT_WRITE_PERMISSIONS
}

/**
 * 判断资源是否具有当前已确认的新建接口。
 * @param resource - 项目专题资源。
 * @returns 属于里程碑或交付时返回 true。
 */
export function isProjectCreateResource(resource: ManagementResource): resource is ProjectCreateResource {
  return resource in PROJECT_CREATE_PERMISSIONS
}

function positiveId(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value)
  return typeof value === 'string' && /^[1-9]\d*$/u.test(value) ? value : undefined
}

function text(record: ProjectRecord, ...keys: readonly string[]): string | undefined {
  const value = field(record, ...keys)
  return value === undefined ? undefined : String(value)
}

function initialText(record: ProjectRecord, ...keys: readonly string[]): string {
  return text(record, ...keys) ?? ''
}

function integerText(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return String(value)
  if (typeof value !== 'string' || !/^-?\d+$/u.test(value.trim())) return undefined
  const parsed = Number(value.trim())
  return Number.isSafeInteger(parsed) ? String(parsed) : undefined
}

/**
 * 生成字典下拉字段；字典不可用时降级为保留当前原值的文本输入，不编造枚举。
 * @param name - 提交字段名。
 * @param label - 表单显示标签。
 * @param dictionary - 已加载的正式字典映射。
 * @param original - 当前记录原值；无原值时缺省。
 * @returns 下拉字段或字典不可用时的文本字段。
 */
export function dictionaryField(name: string, label: string, dictionary: Readonly<Record<string, string>> | undefined,
  original: string | undefined): BusinessWriteField {
  const options = Object.entries(dictionary ?? {}).map(([value, text]) => ({ value, label: text }))
  if (options.length === 0) {
    return { name, label: `${label}（字典暂不可用）`, type: 'text',
      placeholder: original === undefined ? '字典暂不可用，留空则不修改' : `当前原值：${original}` }
  }
  if (original !== undefined && !options.some(option => option.value === original)) {
    options.push({ value: original, label: `未定义标签（${original}）` })
  }
  return { name, label, type: 'select', options }
}

/**
 * 校验必填文本与数值，再交给共享精简逻辑跳过未填写字段。
 * @param values - 表单取值。
 * @param required - 必填文本规则。
 * @param numeric - 数值与整数规则。
 * @returns 可直接提交的精简请求体。
 */
export function buildBody(values: BusinessWriteValues, required: readonly RequiredRule[],
  numeric: readonly NumericRule[]): Readonly<Record<string, unknown>> {
  for (const rule of required) {
    const value = values[rule.key]
    if (typeof value !== 'string' || value.trim() === '') throw new Error(`${rule.label}不能为空。`)
  }
  for (const rule of numeric) {
    const value = values[rule.key]
    if (typeof value !== 'string' || value.trim() === '') continue
    const number = Number(value.trim())
    if (!Number.isFinite(number)) throw new Error(`${rule.label}需填写数字。`)
    if (rule.integer === true && !Number.isInteger(number)) throw new Error(`${rule.label}需填写整数。`)
    if (rule.minimum !== undefined && number < rule.minimum) throw new Error(`${rule.label}不能小于 ${rule.minimum}。`)
  }
  return compactWriteBody(values, numeric.map(rule => rule.key))
}

function taskFields(dictionaries: ProjectDictionaries, record?: ProjectRecord): readonly BusinessWriteField[] {
  const status = record === undefined ? undefined : text(record, 'status')
  const riskLevel = record === undefined ? undefined : text(record, 'risk_level')
  return [
    { name: 'name', label: '任务名称', type: 'text', required: true },
    dictionaryField('status', '状态', dictionaries.ss_project_task_status, status),
    { name: 'progress_percent', label: '进度（%）', type: 'number', min: 0, step: 'any' },
    { name: 'description', label: '说明', type: 'textarea' },
    { name: 'plan_start', label: '计划开始', type: 'text' },
    { name: 'plan_end', label: '计划完成', type: 'text' },
    dictionaryField('risk_level', '风险等级', dictionaries.ss_project_risk_level, riskLevel),
  ]
}

function taskInitialValues(record: ProjectRecord): BusinessWriteValues {
  return {
    name: initialText(record, 'name'), status: initialText(record, 'status'),
    progress_percent: initialText(record, 'progress_percent'), description: initialText(record, 'description'),
    plan_start: initialText(record, 'plan_start'), plan_end: initialText(record, 'plan_end'),
    risk_level: initialText(record, 'risk_level'),
  }
}

function buildTaskBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  return buildBody(values, [{ key: 'name', label: '任务名称' }],
    [{ key: 'progress_percent', label: '进度（%）', minimum: 0 }])
}

function taskAvailability(projectCode: string, id: string, record: ProjectRecord,
  dictionaries: ProjectDictionaries): ProjectWriteAvailability {
  const name = text(record, 'name')
  if (name === undefined) return { reason: '任务记录缺少任务名称，暂不能提交更新。' }
  return { action: {
    id: `project-task:${projectCode}:${id}`,
    title: `更新任务 · ${name}`,
    description: '更新任务名称、状态、进度与说明；提交后由后台更新任务记录。',
    submitLabel: '确认更新任务',
    successText: '任务已更新，正在重新读取当前项目数据。',
    note: '仅提交已填写的字段；任务名称必填，状态选项来自后台状态字典。',
    permission: PROJECT_WRITE_PERMISSIONS.tasks,
    path: `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}/tasks/${id}`,
    method: 'PUT',
    fields: taskFields(dictionaries, record),
    initialValues: taskInitialValues(record),
    buildBody: buildTaskBody,
  } }
}

function riskFields(dictionaries: ProjectDictionaries, record?: ProjectRecord): readonly BusinessWriteField[] {
  const status = record === undefined ? undefined : text(record, 'status')
  const riskLevel = record === undefined ? undefined : text(record, 'risk_level')
  return [
    { name: 'title', label: '风险事项', type: 'text', required: true },
    dictionaryField('status', '状态', dictionaries.ss_project_risk_status, status),
    dictionaryField('risk_level', '风险等级', dictionaries.ss_project_risk_level, riskLevel),
    { name: 'mitigation_plan', label: '应对措施', type: 'textarea' },
    { name: 'deadline', label: '处理期限', type: 'text' },
    { name: 'description', label: '说明', type: 'textarea' },
    { name: 'impact', label: '影响', type: 'text' },
  ]
}

function riskInitialValues(record: ProjectRecord): BusinessWriteValues {
  return {
    title: initialText(record, 'title'), status: initialText(record, 'status'),
    risk_level: initialText(record, 'risk_level'), mitigation_plan: initialText(record, 'mitigation_plan'),
    deadline: initialText(record, 'deadline'), description: initialText(record, 'description'),
    impact: initialText(record, 'impact'),
  }
}

function buildRiskBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  return buildBody(values, [{ key: 'title', label: '风险事项' }], [])
}

function riskAvailability(projectCode: string, id: string, record: ProjectRecord,
  dictionaries: ProjectDictionaries): ProjectWriteAvailability {
  const title = text(record, 'title')
  if (title === undefined) return { reason: '风险记录缺少风险事项标题，暂不能提交更新。' }
  return { action: {
    id: `project-risk:${projectCode}:${id}`,
    title: `更新风险 · ${title}`,
    description: '更新风险标题、状态、等级、应对措施与处理期限；提交后由后台更新风险记录。',
    submitLabel: '确认更新风险',
    successText: '风险信息已更新，正在重新读取当前项目数据。',
    note: '仅提交已填写的字段；风险事项标题必填，状态与等级选项来自后台状态字典。',
    permission: PROJECT_WRITE_PERMISSIONS.risks,
    path: `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}/risks/${id}`,
    method: 'PUT',
    fields: riskFields(dictionaries, record),
    initialValues: riskInitialValues(record),
    buildBody: buildRiskBody,
  } }
}

function changeFields(dictionaries: ProjectDictionaries, record?: ProjectRecord): readonly BusinessWriteField[] {
  const status = record === undefined ? undefined : text(record, 'status')
  return [
    { name: 'title', label: '变更事项', type: 'text', required: true },
    dictionaryField('status', '状态', dictionaries.ss_project_change_status, status),
    { name: 'description', label: '说明', type: 'textarea' },
    { name: 'reason', label: '变更原因', type: 'textarea' },
    { name: 'impact_scope', label: '影响范围', type: 'textarea' },
    { name: 'impact_schedule_days', label: '影响工期（天）', type: 'number', min: 0, step: '1' },
  ]
}

function changeInitialValues(record: ProjectRecord): BusinessWriteValues {
  return {
    title: initialText(record, 'title'), status: initialText(record, 'status'),
    description: initialText(record, 'description'), reason: initialText(record, 'reason'),
    impact_scope: initialText(record, 'impact_scope'), impact_schedule_days: initialText(record, 'impact_schedule_days'),
  }
}

function buildChangeBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  return buildBody(values, [{ key: 'title', label: '变更事项' }],
    [{ key: 'impact_schedule_days', label: '影响工期（天）', integer: true, minimum: 0 }])
}

function changeAvailability(projectCode: string, id: string, record: ProjectRecord,
  dictionaries: ProjectDictionaries): ProjectWriteAvailability {
  const title = text(record, 'title')
  if (title === undefined) return { reason: '变更记录缺少变更事项标题，暂不能提交更新。' }
  return { action: {
    id: `project-change:${projectCode}:${id}`,
    title: `处理变更 · ${title}`,
    description: '更新项目变更标题、状态、原因与影响范围；提交后由后台更新变更记录。',
    submitLabel: '确认变更处理',
    successText: '项目变更已更新，正在重新读取当前项目数据。',
    note: '仅提交已填写的字段；变更事项标题必填，状态选项来自后台状态字典。',
    permission: PROJECT_WRITE_PERMISSIONS.changes,
    path: `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}/changes/${id}`,
    method: 'PUT',
    fields: changeFields(dictionaries, record),
    initialValues: changeInitialValues(record),
    buildBody: buildChangeBody,
  } }
}

function gateFields(dictionaries: ProjectDictionaries, record?: ProjectRecord): readonly BusinessWriteField[] {
  const gateStatus = record === undefined ? undefined : text(record, 'gate_status', 'status')
  return [
    { name: 'gate_code', label: '门禁编码', type: 'text', required: true },
    { name: 'gate_name', label: '门禁名称', type: 'text', required: true },
    { name: 'gate_seq', label: '门禁序号', type: 'number', required: true, step: '1' },
    dictionaryField('gate_status', '门禁状态', dictionaries.shaoshi_gate_status, gateStatus),
    { name: 'review_decision', label: '评审决策', type: 'text' },
    { name: 'review_minutes', label: '评审纪要', type: 'textarea' },
    { name: 'actual_date', label: '实际日期', type: 'text' },
  ]
}

function gateInitialValues(record: ProjectRecord): BusinessWriteValues {
  return {
    gate_code: initialText(record, 'gate_code'), gate_name: initialText(record, 'gate_name', 'name'),
    gate_seq: integerText(record.gate_seq) ?? '', gate_status: initialText(record, 'gate_status', 'status'),
    review_decision: initialText(record, 'review_decision'), review_minutes: initialText(record, 'review_minutes'),
    actual_date: initialText(record, 'actual_date'),
  }
}

function buildGateBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  return buildBody(values, [
    { key: 'gate_code', label: '门禁编码' }, { key: 'gate_name', label: '门禁名称' }, { key: 'gate_seq', label: '门禁序号' },
  ], [{ key: 'gate_seq', label: '门禁序号', integer: true }])
}

function gateAvailability(projectCode: string, id: string, record: ProjectRecord,
  dictionaries: ProjectDictionaries): ProjectWriteAvailability {
  const gateCode = text(record, 'gate_code')
  const gateName = text(record, 'gate_name', 'name')
  const gateSeq = integerText(record.gate_seq)
  if (gateCode === undefined || gateName === undefined || gateSeq === undefined) {
    return { reason: '门禁记录缺少门禁编码、门禁名称或门禁序号，暂不能提交更新。' }
  }
  return { action: {
    id: `project-gate:${projectCode}:${id}`,
    title: `更新门禁 · ${gateName}`,
    description: '更新门禁状态、评审决策与评审纪要；提交后由后台更新门禁记录。',
    submitLabel: '确认更新门禁',
    successText: '门禁信息已更新，正在重新读取当前项目数据。',
    note: '仅提交已填写的字段；门禁编码、名称与序号为必填项，已按当前记录预填。',
    permission: PROJECT_WRITE_PERMISSIONS.gates,
    path: `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}/gates/${id}`,
    method: 'PUT',
    fields: gateFields(dictionaries, record),
    initialValues: gateInitialValues(record),
    buildBody: buildGateBody,
  } }
}

function acceptanceFields(dictionaries: ProjectDictionaries, record?: ProjectRecord): readonly BusinessWriteField[] {
  const acceptanceType = record === undefined ? undefined : text(record, 'acceptance_type')
  const result = record === undefined ? undefined : text(record, 'result')
  const status = record === undefined ? undefined : text(record, 'status')
  return [
    { name: 'acceptance_date', label: '验收日期', type: 'date' },
    dictionaryField('acceptance_type', '验收类型', dictionaries.ss_acceptance_type, acceptanceType),
    { name: 'customer_signer', label: '客户签署人', type: 'text' },
    { name: 'internal_signer', label: '内部签署人', type: 'text' },
    dictionaryField('result', '验收结果', dictionaries.ss_project_acceptance_result, result),
    dictionaryField('status', '状态', dictionaries.ss_project_acceptance_status, status),
    { name: 'issues', label: '遗留问题', type: 'textarea' },
    { name: 'rectification_due', label: '整改期限', type: 'date' },
    { name: 'remark', label: '备注', type: 'textarea' },
  ]
}

function acceptanceInitialValues(record: ProjectRecord): BusinessWriteValues {
  return {
    acceptance_date: dateText(record, 'acceptance_date'),
    acceptance_type: initialText(record, 'acceptance_type'),
    customer_signer: initialText(record, 'customer_signer'),
    internal_signer: initialText(record, 'internal_signer'),
    result: initialText(record, 'result'),
    status: initialText(record, 'status'),
    issues: initialText(record, 'issues'),
    rectification_due: dateText(record, 'rectification_due'),
    remark: initialText(record, 'remark'),
  }
}

function buildAcceptanceBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  return buildBody(values, [], [])
}

function acceptanceAvailability(projectCode: string, id: string, record: ProjectRecord,
  dictionaries: ProjectDictionaries): ProjectWriteAvailability {
  const title = initialText(record, 'customer_signer') || dateText(record, 'acceptance_date') || '验收记录'
  return { action: {
    id: `project-acceptance:${projectCode}:${id}`,
    title: `更新验收 · ${title}`,
    description: '更新验收日期、类型、签署人、验收结果与状态；提交后由后台更新验收记录。',
    submitLabel: '确认更新验收',
    successText: '验收记录已更新，正在重新读取当前项目数据。',
    note: '仅提交已填写的字段；验收类型、验收结果与状态选项来自后台状态字典。',
    permission: PROJECT_WRITE_PERMISSIONS.acceptances,
    path: `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}/acceptances/${id}`,
    method: 'PUT',
    fields: acceptanceFields(dictionaries, record),
    initialValues: acceptanceInitialValues(record),
    buildBody: buildAcceptanceBody,
  } }
}

function dateText(record: ProjectRecord, ...keys: readonly string[]): string {
  const value = text(record, ...keys)
  return value === undefined ? '' : value.slice(0, 10)
}

function flagValue(record: ProjectRecord, ...keys: readonly string[]): boolean {
  for (const key of keys) {
    const value = record[key]
    if (value === true || value === 1 || value === '1' || value === 'true') return true
  }
  return false
}

function milestoneFields(dictionaries: ProjectDictionaries, record?: ProjectRecord): readonly BusinessWriteField[] {
  const status = record === undefined ? undefined : text(record, 'status')
  return [
    { name: 'code', label: '里程碑编码', type: 'text' },
    { name: 'name', label: '里程碑名称', type: 'text', required: true },
    dictionaryField('status', '状态', dictionaries.ss_project_milestone_status, status),
    { name: 'plan_date', label: '计划日期', type: 'date' },
    { name: 'actual_date', label: '实际日期', type: 'date' },
    { name: 'progress_percent', label: '进度（%）', type: 'number', min: 0, step: 'any' },
    { name: 'owner_user_id', label: '负责人用户标识', type: 'number', min: 1, step: '1' },
    { name: 'milestone_type', label: '里程碑类型', type: 'text' },
    { name: 'duration_days', label: '时长（天）', type: 'number', min: 0, step: '1' },
    { name: 'is_critical', label: '关键里程碑', type: 'checkbox' },
    { name: 'sort_order', label: '排序序号', type: 'number', step: '1' },
    { name: 'description', label: '说明', type: 'textarea' },
  ]
}

function milestoneInitialValues(record: ProjectRecord): BusinessWriteValues {
  return {
    code: initialText(record, 'code'),
    name: initialText(record, 'name'),
    status: initialText(record, 'status'),
    plan_date: dateText(record, 'plan_date'),
    actual_date: dateText(record, 'actual_date'),
    progress_percent: initialText(record, 'progress_percent'),
    owner_user_id: initialText(record, 'owner_user_id'),
    milestone_type: initialText(record, 'milestone_type'),
    duration_days: initialText(record, 'duration_days'),
    is_critical: flagValue(record, 'is_critical'),
    sort_order: initialText(record, 'sort_order'),
    description: initialText(record, 'description'),
  }
}

function buildMilestoneBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  return buildBody(values, [{ key: 'name', label: '里程碑名称' }], [
    { key: 'progress_percent', label: '进度（%）', minimum: 0 },
    { key: 'owner_user_id', label: '负责人用户标识', integer: true, minimum: 1 },
    { key: 'duration_days', label: '时长（天）', integer: true, minimum: 0 },
    { key: 'sort_order', label: '排序序号', integer: true },
  ])
}

function deliveryFields(dictionaries: ProjectDictionaries, record?: ProjectRecord): readonly BusinessWriteField[] {
  const status = record === undefined ? undefined : text(record, 'status')
  return [
    { name: 'deliverables', label: '交付物', type: 'text', required: true },
    { name: 'customer_receiver', label: '客户接收人', type: 'text', required: true },
    dictionaryField('status', '状态', dictionaries.ss_project_delivery_status, status),
    { name: 'delivery_type', label: '交付类型', type: 'text', placeholder: '按后台交付类型原值填写' },
    { name: 'planned_date', label: '计划交付', type: 'date' },
    { name: 'actual_date', label: '实际交付', type: 'date' },
    { name: 'acceptance_id', label: '验收标识', type: 'number', min: 1, step: '1' },
    { name: 'shipment_id', label: '发运标识', type: 'number', min: 1, step: '1' },
    { name: 'signed_delivery_note_file_id', label: '签收单文件标识', type: 'number', min: 1, step: '1' },
    { name: 'attachment_url', label: '附件链接', type: 'text' },
    { name: 'remark', label: '备注', type: 'textarea' },
  ]
}

function deliveryInitialValues(record: ProjectRecord): BusinessWriteValues {
  return {
    deliverables: initialText(record, 'deliverables'),
    customer_receiver: initialText(record, 'customer_receiver'),
    status: initialText(record, 'status'),
    delivery_type: initialText(record, 'delivery_type'),
    planned_date: dateText(record, 'planned_date'),
    actual_date: dateText(record, 'actual_date'),
    acceptance_id: initialText(record, 'acceptance_id'),
    shipment_id: initialText(record, 'shipment_id'),
    signed_delivery_note_file_id: initialText(record, 'signed_delivery_note_file_id'),
    attachment_url: initialText(record, 'attachment_url'),
    remark: initialText(record, 'remark'),
  }
}

function buildDeliveryBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  return buildBody(values, [
    { key: 'deliverables', label: '交付物' },
    { key: 'customer_receiver', label: '客户接收人' },
  ], [
    { key: 'acceptance_id', label: '验收标识', integer: true, minimum: 1 },
    { key: 'shipment_id', label: '发运标识', integer: true, minimum: 1 },
    { key: 'signed_delivery_note_file_id', label: '签收单文件标识', integer: true, minimum: 1 },
  ])
}

function milestoneAvailability(projectCode: string, id: string, record: ProjectRecord,
  dictionaries: ProjectDictionaries): ProjectWriteAvailability {
  const name = text(record, 'name')
  if (name === undefined || name.trim() === '') return { reason: '里程碑记录缺少里程碑名称，暂不能提交更新。' }
  return { action: {
    id: `project-milestone:${projectCode}:${id}`,
    title: `更新里程碑 · ${name}`,
    description: '更新里程碑名称、状态、计划与实际日期、进度与负责人；提交后由后台更新里程碑记录。',
    submitLabel: '确认更新里程碑',
    successText: '里程碑已更新，正在重新读取当前项目数据。',
    note: '仅提交已填写的字段；里程碑名称必填，状态选项来自后台状态字典。',
    permission: PROJECT_WRITE_PERMISSIONS.milestones,
    path: `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}/milestones/${id}`,
    method: 'PUT',
    fields: milestoneFields(dictionaries, record),
    initialValues: milestoneInitialValues(record),
    buildBody: buildMilestoneBody,
  } }
}

function deliveryAvailability(projectCode: string, id: string, record: ProjectRecord,
  dictionaries: ProjectDictionaries): ProjectWriteAvailability {
  const deliverables = text(record, 'deliverables')
  const receiver = text(record, 'customer_receiver')
  if (deliverables === undefined || deliverables.trim() === ''
    || receiver === undefined || receiver.trim() === '') {
    return { reason: '交付记录缺少交付物或客户接收人，暂不能提交更新。' }
  }
  return { action: {
    id: `project-delivery:${projectCode}:${id}`,
    title: `更新交付 · ${deliverables}`,
    description: '更新交付物、客户接收人、状态、交付日期与关联标识；提交后由后台更新交付记录。',
    submitLabel: '确认更新交付',
    successText: '交付记录已更新，正在重新读取当前项目数据。',
    note: '仅提交已填写的字段；交付物与客户接收人必填，状态选项来自后台状态字典。',
    permission: PROJECT_WRITE_PERMISSIONS.deliveries,
    path: `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}/deliveries/${id}`,
    method: 'PUT',
    fields: deliveryFields(dictionaries, record),
    initialValues: deliveryInitialValues(record),
    buildBody: buildDeliveryBody,
  } }
}

/**
 * 根据项目资源、当前项目编码与原始记录生成更新入口；缺少标识或必填字段时返回原因。
 * @param resource - 项目专题资源。
 * @param projectCode - 当前所选项目编码，用于拼接白名单路径。
 * @param record - 表格行对应的后台原始记录。
 * @param dictionaries - 当前专题已加载的正式字典。
 * @returns 可执行动作、不可更新原因；资源不支持更新时返回 undefined。
 */
export function projectWriteAvailability(resource: ManagementResource, projectCode: string,
  record: ProjectRecord | undefined, dictionaries: ProjectDictionaries): ProjectWriteAvailability | undefined {
  if (!isProjectWriteResource(resource)) return undefined
  if (!PROJECT_CODE_PATTERN.test(projectCode)) return { reason: '项目编码格式不符合要求，暂不能提交更新。' }
  if (record === undefined) return { reason: '记录缺少必要信息，暂不能提交更新。' }
  const id = positiveId(record.id)
  if (id === undefined) return { reason: '记录缺少有效编号，暂不能提交更新。' }
  if (resource === 'tasks') return taskAvailability(projectCode, id, record, dictionaries)
  if (resource === 'risks') return riskAvailability(projectCode, id, record, dictionaries)
  if (resource === 'changes') return changeAvailability(projectCode, id, record, dictionaries)
  if (resource === 'gates') return gateAvailability(projectCode, id, record, dictionaries)
  if (resource === 'milestones') return milestoneAvailability(projectCode, id, record, dictionaries)
  if (resource === 'acceptances') return acceptanceAvailability(projectCode, id, record, dictionaries)
  return deliveryAvailability(projectCode, id, record, dictionaries)
}

/**
 * 根据项目编码与当前目录生成项目资源的新建动作；项目编码不合法时返回原因。
 * @param resource - 支持新建的项目资源。
 * @param projectCode - 当前所选项目编码，用于拼接白名单路径。
 * @param dictionaries - 当前专题已加载的正式字典。
 * @returns 可执行新建动作或不可用原因。
 */
export function projectCreateAvailability(resource: ProjectCreateResource, projectCode: string,
  dictionaries: ProjectDictionaries): ProjectWriteAvailability {
  if (!PROJECT_CODE_PATTERN.test(projectCode)) return { reason: '项目编码格式不符合要求，暂不能新增记录。' }
  const base = `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}`
  if (resource === 'tasks') {
    return { action: {
      id: `project-task-create:${projectCode}`,
      title: '新增任务',
      description: '填写任务名称、状态、进度与计划时间；提交后由后台创建任务记录。',
      submitLabel: '确认创建任务',
      successText: '任务已创建，正在重新读取当前项目数据。',
      note: '仅提交已填写的字段；任务名称必填，状态选项来自后台状态字典。',
      permission: PROJECT_CREATE_PERMISSIONS.tasks,
      path: `${base}/tasks`,
      method: 'POST',
      fields: taskFields(dictionaries),
      buildBody: buildTaskBody,
    } }
  }
  if (resource === 'risks') {
    return { action: {
      id: `project-risk-create:${projectCode}`,
      title: '新增风险',
      description: '填写风险事项、等级、应对措施与处理期限；提交后由后台创建风险记录。',
      submitLabel: '确认创建风险',
      successText: '风险已创建，正在重新读取当前项目数据。',
      note: '仅提交已填写的字段；风险事项标题必填，状态与等级选项来自后台状态字典。',
      permission: PROJECT_CREATE_PERMISSIONS.risks,
      path: `${base}/risks`,
      method: 'POST',
      fields: riskFields(dictionaries),
      buildBody: buildRiskBody,
    } }
  }
  if (resource === 'changes') {
    return { action: {
      id: `project-change-create:${projectCode}`,
      title: '新增变更',
      description: '填写变更事项、原因与影响范围；提交后由后台创建项目变更记录。',
      submitLabel: '确认创建变更',
      successText: '项目变更已创建，正在重新读取当前项目数据。',
      note: '仅提交已填写的字段；变更事项标题必填，状态选项来自后台状态字典。',
      permission: PROJECT_CREATE_PERMISSIONS.changes,
      path: `${base}/changes`,
      method: 'POST',
      fields: changeFields(dictionaries),
      buildBody: buildChangeBody,
    } }
  }
  if (resource === 'gates') {
    return { action: {
      id: `project-gate-create:${projectCode}`,
      title: '新增门禁',
      description: '填写门禁编码、名称、序号与评审信息；提交后由后台创建门禁记录。',
      submitLabel: '确认创建门禁',
      successText: '门禁已创建，正在重新读取当前项目数据。',
      note: '仅提交已填写的字段；门禁编码、名称与序号为必填项，门禁状态选项来自后台状态字典。',
      permission: PROJECT_CREATE_PERMISSIONS.gates,
      path: `${base}/gates`,
      method: 'POST',
      fields: gateFields(dictionaries),
      buildBody: buildGateBody,
    } }
  }
  if (resource === 'acceptances') {
    return { action: {
      id: `project-acceptance-create:${projectCode}`,
      title: '新增验收',
      description: '填写验收日期、类型、签署人与验收结果；提交后由后台创建验收记录。',
      submitLabel: '确认创建验收',
      successText: '验收记录已创建，正在重新读取当前项目数据。',
      note: '仅提交已填写的字段；验收类型、验收结果与状态选项来自后台状态字典。',
      permission: PROJECT_CREATE_PERMISSIONS.acceptances,
      path: `${base}/acceptances`,
      method: 'POST',
      fields: acceptanceFields(dictionaries),
      buildBody: buildAcceptanceBody,
    } }
  }
  if (resource === 'milestones') {
    return { action: {
      id: `project-milestone-create:${projectCode}`,
      title: '新增里程碑',
      description: '填写里程碑名称、计划日期、状态与负责人；提交后由后台创建里程碑记录。',
      submitLabel: '确认创建里程碑',
      successText: '里程碑已创建，正在重新读取当前项目数据。',
      note: '仅提交已填写的字段；里程碑名称必填，状态选项来自后台状态字典。',
      permission: PROJECT_CREATE_PERMISSIONS.milestones,
      path: `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}/milestones`,
      method: 'POST',
      fields: milestoneFields(dictionaries),
      buildBody: buildMilestoneBody,
    } }
  }
  return { action: {
    id: `project-delivery-create:${projectCode}`,
    title: '新增交付',
    description: '填写交付物、客户接收人、计划日期与状态；提交后由后台创建交付记录。',
    submitLabel: '确认创建交付',
    successText: '交付记录已创建，正在重新读取当前项目数据。',
    note: '仅提交已填写的字段；交付物与客户接收人必填，状态选项来自后台状态字典。',
    permission: PROJECT_CREATE_PERMISSIONS.deliveries,
    path: `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}/deliveries`,
    method: 'POST',
    fields: deliveryFields(dictionaries),
    buildBody: buildDeliveryBody,
  } }
}
