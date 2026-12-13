/** 当前员工的项目详情数据入口；只调用宿主同源代理，不处理界面状态。 */
import type { ProjectDetailTab } from './project-selection-viewmodel.ts'
import type { ProjectDetailData, ProjectDetailResource, ProjectRecord, ProjectResourceData } from './project-detail-model.ts'

const resources: readonly ProjectDetailResource[] = ['budgets', 'finance-summary', 'purchase-orders', 'milestones', 'gates', 'stakeholders', 'documents', 'reports']

/** 将未知 JSON 缩窄为记录。 */
function record(value: unknown): ProjectRecord | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as ProjectRecord : undefined
}

/** 读取一项资源，并区分请求失败与正常空列表。 */
async function loadOne(code: string, resource: ProjectDetailResource, signal: AbortSignal): Promise<ProjectResourceData> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) return { failed: true }
  try {
    const response = await fetch(`/yuanshu-workbench/projects/${encodeURIComponent(code)}/${resource}`, {
      headers: { authorization: `Bearer ${token}`, 'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '' }, signal,
    })
    if (!response.ok) return { failed: true, status: response.status }
    const envelope = record(await response.json())
    const businessCode = envelope?.code
    if (typeof businessCode === 'number' && businessCode !== 0 && businessCode !== 200 && businessCode !== 201) {
      return { failed: true, status: businessCode }
    }
    const data = record(envelope?.data)
    return data === undefined ? { failed: true } : { data, failed: false }
  } catch {
    return { failed: true }
  }
}

/** 并发读取当前项目详情；调用方用 AbortSignal 防止旧项目响应覆盖。 */
export async function loadProjectDetails(code: string, signal: AbortSignal, tab?: ProjectDetailTab): Promise<ProjectDetailData> {
  const selected: readonly ProjectDetailResource[] = tab === undefined ? resources
    : tab === 'cost' ? ['budgets', 'finance-summary'] : tab === 'procurement' ? ['purchase-orders']
      : tab === 'progress' ? ['milestones', 'gates'] : tab === 'relations' ? ['stakeholders'] : ['documents', 'reports']
  const entries = await Promise.all(selected.map(async resource => [resource, await loadOne(code, resource, signal)] as const))
  return Object.fromEntries([...resources.map(resource => [resource, { failed: true }]), ...entries]) as ProjectDetailData
}
