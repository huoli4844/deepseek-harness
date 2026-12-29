/** 项目主档写操作：基于已确认的项目接口构造新建与编辑动作；不发起请求、不依赖 React。 */
import type { BusinessWriteAction, BusinessWriteField, BusinessWriteValues } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ProjectRecord } from './project-detail-model.ts'
import type { ProjectDictionaries } from './project-management-model.ts'
import { field } from './project-detail-viewmodel.ts'
import {
  buildBody, dictionaryField, type NumericRule, type ProjectWriteAvailability, type RequiredRule,
} from './project-write.ts'

/** 新建项目权限编码。 */
export const PROJECT_BASIC_CREATE_PERMISSION = 'shaoshi.business.project.projects:create'
/** 编辑项目权限编码。 */
export const PROJECT_BASIC_UPDATE_PERMISSION = 'shaoshi.business.project.projects:update'

const PROJECT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u
const REQUIRED: readonly RequiredRule[] = [
  { key: 'code', label: '项目编码' },
  { key: 'name', label: '项目名称' },
  { key: 'manager_user_id', label: '项目经理用户标识' },
]
const NUMERIC: readonly NumericRule[] = [
  { key: 'manager_user_id', label: '项目经理用户标识', integer: true, minimum: 1 },
  { key: 'customer_id', label: '归属公司（客户标识）', integer: true, minimum: 1 },
  { key: 'budget_amount', label: '预算金额', minimum: 0 },
  { key: 'contract_amount', label: '合同金额', minimum: 0 },
  { key: 'progress_percent', label: '进度（%）', minimum: 0 },
]

function textOf(record: ProjectRecord, key: string): string {
  const value = field(record, key)
  return typeof value === 'string' ? value : typeof value === 'number' ? String(value) : ''
}

function dateOf(record: ProjectRecord, key: string): string {
  return textOf(record, key).slice(0, 10)
}

function projectFields(dictionaries: ProjectDictionaries, record?: ProjectRecord): readonly BusinessWriteField[] {
  const stage = record === undefined ? undefined : textOf(record, 'stage') || undefined
  const status = record === undefined ? undefined : textOf(record, 'status') || undefined
  const riskLevel = record === undefined ? undefined : textOf(record, 'risk_level') || undefined
  return [
    { name: 'code', label: '项目编码', type: 'text', required: true },
    { name: 'name', label: '项目名称', type: 'text', required: true },
    { name: 'manager_user_id', label: '项目经理用户标识', type: 'number', required: true, min: 1, step: '1' },
    { name: 'customer_id', label: '归属公司（客户标识）', type: 'number', min: 1, step: '1' },
    dictionaryField('stage', '当前阶段', dictionaries.shaoshi_stage, stage),
    dictionaryField('status', '项目状态', dictionaries.shaoshi_status_59, status),
    dictionaryField('risk_level', '风险等级', dictionaries.ss_project_risk_level, riskLevel),
    { name: 'start_date', label: '计划开始', type: 'date' },
    { name: 'end_date', label: '计划完成', type: 'date' },
    { name: 'actual_start_date', label: '实际开始', type: 'date' },
    { name: 'actual_end_date', label: '实际完成', type: 'date' },
    { name: 'budget_amount', label: '预算金额', type: 'number', min: 0, step: 'any' },
    { name: 'contract_amount', label: '合同金额', type: 'number', min: 0, step: 'any' },
    { name: 'progress_percent', label: '进度（%）', type: 'number', min: 0, step: 'any' },
    { name: 'goals', label: '项目目标', type: 'textarea' },
    { name: 'scope', label: '项目范围', type: 'textarea' },
    { name: 'description', label: '项目说明', type: 'textarea' },
  ]
}

function projectInitialValues(record: ProjectRecord): BusinessWriteValues {
  const customerId = textOf(record, 'customer_id')
  return {
    code: textOf(record, 'code'),
    name: textOf(record, 'name'),
    manager_user_id: textOf(record, 'manager_user_id'),
    customer_id: customerId === '0' ? '' : customerId,
    stage: textOf(record, 'stage'),
    status: textOf(record, 'status'),
    risk_level: textOf(record, 'risk_level'),
    start_date: dateOf(record, 'start_date'),
    end_date: dateOf(record, 'end_date'),
    actual_start_date: dateOf(record, 'actual_start_date'),
    actual_end_date: dateOf(record, 'actual_end_date'),
    budget_amount: textOf(record, 'budget_amount'),
    contract_amount: textOf(record, 'contract_amount'),
    progress_percent: textOf(record, 'progress_percent'),
    goals: textOf(record, 'goals'),
    scope: textOf(record, 'scope'),
    description: textOf(record, 'description'),
  }
}

function buildProjectBody(values: BusinessWriteValues): Readonly<Record<string, unknown>> {
  const body = buildBody(values, REQUIRED, NUMERIC)
  const code = body.code
  if (typeof code !== 'string' || !PROJECT_CODE_PATTERN.test(code)) throw new Error('项目编码格式不符合要求。')
  return body
}

/**
 * 生成新建项目动作；字段只使用已确认的项目请求字段。
 * @param dictionaries - 当前已加载的正式字典。
 * @returns 可执行的新建项目动作。
 */
export function projectBasicCreateAvailability(dictionaries: ProjectDictionaries): ProjectWriteAvailability {
  return { action: {
    id: 'project-basic:create',
    title: '新增项目',
    description: '填写项目编码、名称与负责人等基础信息；提交后由后台创建项目。',
    submitLabel: '确认创建项目',
    successText: '项目已创建，正在重新读取工作台项目数据。',
    note: '仅提交已填写的字段；项目编码、项目名称与项目经理用户标识为必填项，阶段与状态选项来自后台字典。',
    permission: PROJECT_BASIC_CREATE_PERMISSION,
    path: '/api/v1/apps/shaoshi/projects',
    method: 'POST',
    fields: projectFields(dictionaries),
    buildBody: buildProjectBody,
  } }
}

/**
 * 生成编辑项目动作；缺少项目档案或负责人标识时返回不可编辑原因。
 * @param record - 当前项目原始档案记录。
 * @param projectCode - 当前项目编码，用于拼接更新路径。
 * @param dictionaries - 当前已加载的正式字典。
 * @returns 可执行的编辑项目动作或不可编辑原因。
 */
export function projectBasicUpdateAvailability(record: ProjectRecord | undefined, projectCode: string,
  dictionaries: ProjectDictionaries): ProjectWriteAvailability {
  if (!PROJECT_CODE_PATTERN.test(projectCode)) return { reason: '项目编码格式不符合要求，暂不能编辑项目。' }
  if (record === undefined) return { reason: '项目档案暂未返回，暂不能编辑项目。' }
  const manager = textOf(record, 'manager_user_id')
  if (manager === '' || manager === '0') return { reason: '项目档案缺少项目经理用户标识，暂不能提交编辑。' }
  return { action: {
    id: `project-basic:update:${projectCode}`,
    title: '编辑项目',
    description: '更新项目名称、负责人、阶段、状态、日期、金额与说明；提交后由后台更新项目档案。',
    submitLabel: '确认更新项目',
    successText: '项目档案已更新，正在重新读取项目数据。',
    note: '仅提交已填写的字段；项目编码、项目名称与项目经理用户标识为必填项，阶段与状态选项来自后台字典。',
    permission: PROJECT_BASIC_UPDATE_PERMISSION,
    path: `/api/v1/apps/shaoshi/projects/${encodeURIComponent(projectCode)}`,
    method: 'PUT',
    fields: projectFields(dictionaries, record),
    initialValues: projectInitialValues(record),
    buildBody: buildProjectBody,
  } }
}

/** 编辑项目动作的化简辅助：把可用性结果转为可执行动作。 */
export function projectBasicAction(availability: ProjectWriteAvailability): BusinessWriteAction | undefined {
  return 'action' in availability ? availability.action : undefined
}
