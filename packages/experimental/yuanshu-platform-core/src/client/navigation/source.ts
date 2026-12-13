/** 导航同源通道和项目定位数据入口；无模型调用或业务写入。 */
import { navigationRequestSchema, type NavigationCommand, type NavigationReceipt, type NavigationSnapshot } from '../../navigation/model.ts'
import type { ProjectCardData } from '../modules/platform-home/ProjectCardList.tsx'

/** 以当前账号调用宿主桥接；JSON 不包含凭据。 */
export async function navigationRequest(session: string, action: string, signal: AbortSignal, body?: unknown): Promise<unknown> {
  const response = await fetch(`/yuanshu-workbench/navigation/${action}?session_id=${encodeURIComponent(session)}`, {
    method: body === undefined ? 'GET' : 'POST', signal,
    headers: { authorization: `Bearer ${localStorage.getItem('workbench-client-token') ?? ''}`,
      'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '', 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  if (!response.ok) throw new Error('导航通道暂不可用')
  const envelope: unknown = await response.json()
  return typeof envelope === 'object' && envelope !== null && 'data' in envelope ? envelope.data : undefined
}

/** 只接受宿主发布的导航请求结构。 */
export function parseNavigationCommand(value: unknown): NavigationCommand | undefined {
  if (!value || typeof value !== 'object' || !('id' in value) || typeof value.id !== 'string') return undefined
  const { id, ...rest } = value
  const parsed = navigationRequestSchema.safeParse(rest)
  return parsed.success ? { ...parsed.data, id } : undefined
}

/** 读取指定项目的真实档案，权限由现有后台接口校验。 */
export async function navigationProject(code: string, signal: AbortSignal): Promise<ProjectCardData> {
  const response = await fetch(`/yuanshu-workbench/projects/${encodeURIComponent(code)}`, { signal,
    headers: { authorization: `Bearer ${localStorage.getItem('workbench-client-token') ?? ''}`,
      'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '' },
  })
  if (!response.ok) throw new Error('无法访问该项目，请核对项目编码和权限')
  const value: unknown = await response.json()
  if (!value || typeof value !== 'object' || !('data' in value) || !value.data || typeof value.data !== 'object'
    || ('code' in value && value.code !== 0 && value.code !== 200) || !('project' in value.data)) throw new Error('项目数据不可用')
  const project = value.data.project
  if (!project || typeof project !== 'object' || !('code' in project) || !('name' in project)
    || typeof project.code !== 'string' || typeof project.name !== 'string' || project.code !== code) throw new Error('项目编码未能核实')
  return { code: project.code, name: project.name,
    stage: 'stage' in project && typeof project.stage === 'string' ? project.stage : '',
    status: 'status' in project && typeof project.status === 'string' ? project.status : '' }
}

export type { NavigationReceipt, NavigationSnapshot }
