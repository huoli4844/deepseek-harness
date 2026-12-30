/**
 * 我的工作字段中文标签：岗位范围、业务域、严重度与事项状态。
 *
 * 纯函数，不依赖 React 或网络；未知英文编码返回 undefined，避免界面直接显示原值。
 */
import type { RawMyWorkRole } from './my-work-model.ts'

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
