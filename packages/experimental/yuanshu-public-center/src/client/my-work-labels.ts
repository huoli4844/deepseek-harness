/**
 * 我的工作字段中文标签：岗位范围、业务域、严重度与事项状态。
 *
 * 纯函数，不依赖 React 或网络；未知英文编码返回 undefined，避免界面直接显示原值。
 */
import type { MyWorkPanelId, RawMyWorkProfile, RawMyWorkRole } from './my-work-model.ts'

const SCOPE_TYPE_LABELS: Readonly<Record<string, string>> = {
  company: '全公司', department: '部门', project: '项目', personal: '个人', all: '全部数据',
}

const DOMAIN_LABELS: Readonly<Record<string, string>> = {
  procurement: '采购', purchase: '采购', material: '物资', materials: '物资', quality: '质量',
  finance: '财务', hr: '人力', human: '人力', project: '项目', projects: '项目',
  executive: '经营', engineering: '工程', manufacturing: '制造', equipment: '设备',
  delivery: '交付', production: '生产', sales: '销售', admin: '管理',
}

const SEVERITY_LABELS: Readonly<Record<string, string>> = {
  critical: '紧急', urgent: '紧急', high: '高', medium: '中', normal: '普通', low: '低', warning: '关注',
}

const ITEM_STATUS_LABELS: Readonly<Record<string, string>> = {
  open: '待处理', pending: '待处理', in_progress: '进行中', active: '进行中', processing: '处理中',
  completed: '已完成', done: '已完成', closed: '已关闭', cancelled: '已取消', canceled: '已取消',
  blocked: '受阻', overdue: '已逾期', draft: '草稿',
}

function chineseText(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed
}

function mappedLabel(value: unknown, labels: Readonly<Record<string, string>>): string | undefined {
  const raw = chineseText(value)
  if (raw === undefined) return undefined
  const mapped = labels[raw.toLowerCase()]
  if (mapped !== undefined) return mapped
  return /[\u4e00-\u9fff]/u.test(raw) ? raw : undefined
}

/** 后台工作台编码到主面板标识的映射；用于按当前员工生效插件过滤页首工作台标题。 */
const WORKBENCH_PANEL_BY_CODE: Readonly<Record<string, MyWorkPanelId>> = {
  procurement: 'yuanshu-procurement-center',
  material: 'yuanshu-material-center',
  quality: 'yuanshu-quality-center',
  finance: 'yuanshu-finance-center',
  hr: 'yuanshu-human-center',
  human: 'yuanshu-human-center',
  project: 'yuanshu-project-management',
  projects: 'yuanshu-project-management',
  executive: 'yuanshu-executive-center',
}

/** 后台工作台中文名称到主面板标识的兜底映射，兼容旧版未返回编码的响应。 */
const WORKBENCH_PANEL_BY_NAME: Readonly<Record<string, MyWorkPanelId>> = {
  '采购工作台': 'yuanshu-procurement-center',
  '物资工作台': 'yuanshu-material-center',
  '质量工作台': 'yuanshu-quality-center',
  '财务工作台': 'yuanshu-finance-center',
  '人力工作台': 'yuanshu-human-center',
  '项目工作台': 'yuanshu-project-management',
  '项目管理工作台': 'yuanshu-project-management',
  '经营工作台': 'yuanshu-executive-center',
}

/**
 * 旧版后台仍可能返回“项目管理工作台”名称，展示时统一使用现行的“项目工作台”。
 * @param name - 后台返回的工作台名称。
 * @returns 规范化后的展示名称。
 */
export function displayWorkbenchName(name: string | undefined): string | undefined {
  return name === '项目管理工作台' ? '项目工作台' : name
}

/**
 * 解析岗位档案对应的工作台主面板；无法识别时返回 undefined。
 * @param data - 岗位档案投影。
 * @returns 工作台主面板标识。
 */
export function workbenchPanelId(data: RawMyWorkProfile | undefined): MyWorkPanelId | undefined {
  if (data === undefined) return undefined
  const code = data.workbenchCode?.trim().toLowerCase()
  if (code !== undefined && code !== '') return WORKBENCH_PANEL_BY_CODE[code]
  const name = displayWorkbenchName(data.workbenchName?.trim())
  return name === undefined ? undefined : WORKBENCH_PANEL_BY_NAME[name]
}

/**
 * 拼接单个岗位的数据范围文本；未知范围编码不直接显示英文。
 * @param role - 岗位档案条目。
 * @returns 中文范围说明；字段缺失时返回范围待确认。
 */
export function roleScopeText(role: RawMyWorkRole): string {
  const parts: string[] = []
  if (role.scopeType !== undefined) {
    const label = SCOPE_TYPE_LABELS[role.scopeType.toLowerCase()]
    parts.push(label ?? '范围待确认')
  }
  if (role.department !== undefined) parts.push(role.department)
  if (role.projectCount !== undefined) parts.push(`${role.projectCount} 个项目`)
  if (role.projectCodes.length > 0) {
    const shown = role.projectCodes.slice(0, 3).join('、')
    parts.push(role.projectCodes.length > 3 ? `项目 ${shown} 等 ${role.projectCodes.length} 项` : `项目 ${shown}`)
  }
  return parts.length === 0 ? '范围待确认' : parts.join(' · ')
}

/**
 * 解析业务域中文标签。
 * @param value - 后台返回的业务域编码或名称。
 * @returns 中文标签或 undefined。
 */
export function domainLabel(value: unknown): string | undefined {
  return mappedLabel(value, DOMAIN_LABELS)
}

/**
 * 解析决策严重度中文标签。
 * @param value - 后台返回的严重度编码或名称。
 * @returns 中文标签或 undefined。
 */
export function severityLabel(value: unknown): string | undefined {
  return mappedLabel(value, SEVERITY_LABELS)
}

/**
 * 解析工作台事项状态显示文本。
 * @param value - 后台返回的状态原值。
 * @returns 中文状态文本或 undefined。
 */
export function workItemStatusLabel(value: unknown): string | undefined {
  return mappedLabel(value, ITEM_STATUS_LABELS)
}
