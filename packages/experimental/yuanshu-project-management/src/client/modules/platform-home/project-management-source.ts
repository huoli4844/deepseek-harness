/** 项目管理专题的数据入口；只访问已鉴权的宿主代理，不直连后台或 MCP。 */
import type { ProjectRecord } from './project-detail-model.ts'
import type { ManagementResource, ManagementResult, ProjectDictionaries } from './project-management-model.ts'

/** 项目主档新建与编辑所需的正式字典，项目列表新增与项目概览编辑共用同一组选项。 */
export const PROJECT_BASIC_DICTIONARY_NAMES = ['shaoshi_status_59', 'shaoshi_stage', 'ss_project_risk_level'] as const

const dictionaries: Readonly<Record<ManagementResource, readonly string[]>> = {
  overview: PROJECT_BASIC_DICTIONARY_NAMES,
  tasks: ['ss_project_task_status', 'ss_project_risk_level'],
  risks: ['ss_project_risk_status', 'ss_project_risk_level'],
  changes: ['ss_project_change_status'], deliveries: ['ss_project_delivery_status'],
  acceptances: ['ss_project_acceptance_status', 'ss_project_acceptance_result', 'ss_acceptance_type'],
  milestones: ['ss_project_milestone_status'], gates: ['shaoshi_gate_status'],
}

/** 安全缩窄后台的对象，拒绝数组与空值。 */
export function projectRecord(value: unknown): value is ProjectRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 读取同源业务代理返回的 { code, data } 信封，区分登录/权限与业务失败。
 * @param url - 同源代理完整请求路径，包含查询参数。
 * @param signal - 请求取消信号。
 * @returns 信封中的 data 字段；不对 data 内部结构做猜测。
 */
export async function projectEnvelope(url: string, signal: AbortSignal): Promise<unknown> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw new Error('登录已失效，请重新登录。')
  const response = await fetch(url, { signal, headers: {
    authorization: `Bearer ${token}`, 'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '',
  } })
  if (response.status === 401 || response.status === 403) throw new Error('当前账号无权查看此项数据。')
  if (!response.ok) throw new Error('数据暂时加载失败，请重试。')
  const envelope: unknown = await response.json()
  if (!projectRecord(envelope)) throw new Error('服务返回的数据格式不正确。')
  if (envelope.code !== undefined && ![0, 200, 201].includes(Number(envelope.code))) {
    throw new Error('后台未能完成查询，请稍后重试。')
  }
  return envelope.data
}

async function request(path: string, signal: AbortSignal): Promise<unknown> {
  return projectEnvelope(`/yuanshu-workbench/${path}`, signal)
}

/** 将后台字典响应转成原值到中文标签的映射，不自行补充枚举。 */
export function projectDictionary(data: unknown): Readonly<Record<string, string>> {
  const entries = Array.isArray(data) ? data : projectRecord(data) && Array.isArray(data.items) ? data.items : []
  return Object.fromEntries(entries.filter(projectRecord).flatMap(entry =>
    (typeof entry.value === 'string' || typeof entry.value === 'number') && typeof entry.label === 'string'
      ? [[String(entry.value), entry.label]] : []))
}

/** 分页资源由后台分页；无分页参数的任务和风险列表由客户端分页。 */
export function managementResourcePaged(resource: ManagementResource): boolean {
  return resource === 'changes' || resource === 'deliveries' || resource === 'acceptances'
}

/**
 * 独立读取项目主档表单字典；单项失败时该项保持空映射，由表单降级为文本输入，不阻断项目列表。
 * @param names - 需要读取的正式字典名称。
 * @param signal - 请求取消信号。
 * @returns 原值到中文标签的字典映射。
 */
export async function loadProjectDictionaries(names: readonly string[], signal: AbortSignal): Promise<ProjectDictionaries> {
  const results = await Promise.allSettled(names.map(name => request(`dicts/${name}`, signal)))
  return Object.fromEntries(names.map((name, index) => {
    const result = results[index]
    return [name, result?.status === 'fulfilled' ? projectDictionary(result.value) : {}]
  }))
}

/** 独立读取专题与字典，字典或财务失败不阻断其他数据展示。 */
export async function loadProjectManagement(code: string, resource: ManagementResource, page: number,
  signal: AbortSignal): Promise<ManagementResult> {
  const projectPath = `projects/${encodeURIComponent(code)}`
  const query = managementResourcePaged(resource) ? `?page=${page}&page_size=20` : ''
  const path = resource === 'overview' ? projectPath : `${projectPath}/${resource}${query}`
  const [main, finance, ...dicts] = await Promise.allSettled([
    request(path, signal), resource === 'overview' ? request(`${projectPath}/finance-summary`, signal) : Promise.resolve(undefined),
    ...dictionaries[resource].map(name => request(`dicts/${name}`, signal)),
  ])
  return {
    data: main.status === 'fulfilled' && projectRecord(main.value) ? main.value : undefined,
    error: main.status === 'rejected' ? main.reason instanceof Error ? main.reason.message : '加载失败，请重试。'
      : !projectRecord(main.value) ? '服务返回的数据格式不正确。' : undefined,
    finance: finance.status === 'fulfilled' && projectRecord(finance.value) ? finance.value : undefined,
    financeError: finance.status === 'rejected' ? '财务数据暂不可用或无访问权限。' : undefined,
    dictionaryError: dicts.some(item => item.status === 'rejected'),
    dictionaries: Object.fromEntries(dictionaries[resource].map((name, index) => {
      const result = dicts[index]
      return [name, result?.status === 'fulfilled' ? projectDictionary(result.value) : {}]
    })),
  }
}
