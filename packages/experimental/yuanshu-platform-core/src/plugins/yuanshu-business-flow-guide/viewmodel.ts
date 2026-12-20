/** 后台证据的纯投影与匹配：不访问网络，不从关系推断已完成或允许执行。 */
import { field } from '../../business-forms/model.ts'
import type { BusinessSuccess, FlowBinding, GuideResult } from './model.ts'
import { localized, type HostLanguage } from '../../host-locale.ts'
/** 读取后台数组，缺失时保持为空，不创建业务记录。 */
export function array(value: unknown): readonly unknown[] { return Array.isArray(value) ? value : [] }
/** 只从真实节点及能力的精确方法/路径匹配建立对应关系。 */
export function bindingFor(flowKey: string, node: unknown, event: BusinessSuccess): FlowBinding | undefined {
  const item = field(node, 'node'), key = field(item, 'key')
  if (typeof key !== 'string' || !array(field(node, 'capabilities')).some(capability =>
    field(capability, 'method') === event.method && field(capability, 'path') === event.path)) return
  const revision = field(node, 'revision')
  return { flowKey, nodeKey: key, ...(typeof revision === 'number' ? { revision } : {}), tables: array(field(item, 'tables')).filter((table): table is string => typeof table === 'string'),
    suggestions: array(field(node, 'outputs')).slice(0, 24).map(edge => ({ source: field(edge, 'source'), target: field(edge, 'target'),
      action: field(edge, 'label'), condition: field(edge, 'condition'), requirement: field(edge, 'requirement') })) }
}
/** 节点名称仅用于缩小只读候选，最终仍须能力精确匹配。 */
export function nodeMatches(node: unknown, title: string): boolean {
  const label = field(node, 'label')
  const normalized = title.replace(/^(?:新建|创建|更新|修改|编辑|提交|审批|查询|少仕)+/u, '').split(' / ')[0]?.trim().replace(/(?:管理|登记|档案|表单|单)$/u, '') ?? ''
  return typeof label === 'string' && normalized.length >= 2 && (label.includes(normalized) || normalized.includes(label))
}
/**
 * 条件说明保留原文，所有步骤均标记为待核验，且记录证据裁剪范围。
 * @param flowKey - 流程标识。
 * @param value - 后台上下文响应。
 * @param language - 当前 Host 语言。
 * @returns 投影后的流程引导结果。
 */
export function projectContext(flowKey: string, value: unknown, language: HostLanguage = 'zh'): GuideResult {
  const observation = field(value, 'observation')
  const state = observation === 'observed' || observation === 'partial_or_unknown' ? observation : 'unknown'
  const next = array(field(value, 'nextSteps'))
  return { state, flowKey, revision: field(value, 'revision'), observation,
    truncated: field(value, 'truncated') === true || array(field(value, 'records')).length > 64
      || array(field(value, 'links')).length > 128 || next.length > 24,
    records: array(field(value, 'records')).slice(0, 64), links: array(field(value, 'links')).slice(0, 128),
    candidates: next.slice(0, 24).map(step => ({ source: field(step, 'source'), target: field(step, 'target'),
      action: field(step, 'action'), condition: field(step, 'condition'), requirement: field(step, 'requirement'),
      eligibility: 'unknown', requiresRecheck: true })),
    reason: localized(language,
      '候选不代表缺失单据、流程完成或已获操作许可；需核对原单据、权限与业务条件。',
      'Candidates do not mean missing documents, process completion, or permission to operate; verify the original document, permissions, and business conditions.') }
}
/** 恢复持久化成功事件时重新检查结构，不接受对话文本充当回执。 */
export function successFromRecord(value: unknown): BusinessSuccess | undefined {
  const id = field(value, 'id'), session = field(value, 'session'), method = field(value, 'method')
  const path = field(value, 'path'), title = field(value, 'title'), recordId = field(value, 'recordId')
  const receiptField = field(value, 'receiptField'), pathParams = field(value, 'pathParams')
  if (typeof id !== 'string' || typeof session !== 'string' || typeof method !== 'string'
    || !['POST', 'PUT', 'PATCH'].includes(method) || typeof path !== 'string' || !path.startsWith('/api/v1/')
    || typeof title !== 'string' || typeof recordId !== 'string' || !pathParams || typeof pathParams !== 'object'
    || Array.isArray(pathParams) || (receiptField !== undefined && typeof receiptField !== 'string')) return
  const params: Record<string, string> = {}
  for (const [key, item] of Object.entries(pathParams)) {
    if (typeof item !== 'string') return
    params[key] = item
  }
  return { id, session, method, path, title, recordId, ...(receiptField === undefined ? {} : { receiptField }), pathParams: params }
}
