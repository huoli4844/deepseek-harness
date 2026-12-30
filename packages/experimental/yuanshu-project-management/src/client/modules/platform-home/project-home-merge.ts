/** 项目工作台个人投影补齐：把岗位工作台 assistant 分区的风险与任务合并进项目首页，纯函数不访问网络。 */
import type { ProjectHome } from './project-home-model.ts'

interface AssistantProjectionItem {
  readonly kind?: unknown
  readonly id?: unknown
  readonly title?: unknown
  readonly code?: unknown
  readonly project?: unknown
  readonly owner?: unknown
  readonly deadline?: unknown
  readonly status?: unknown
}

/**
 * 从岗位工作台投影的 items 补齐项目个人工作台缺失的风险/任务字段。
 * @param home - 项目工作台首页响应。
 * @param data - 岗位工作台 assistant 分区响应。
 * @returns 补齐个人字段后的项目首页；响应结构不符时保持原值。
 */
export function mergeAssistantPersonal(home: ProjectHome, data: unknown): ProjectHome {
  if (typeof data !== 'object' || data === null || !Object.hasOwn(data, 'items')) return home
  const rawItems = Reflect.get(data, 'items') as unknown
  if (!Array.isArray(rawItems)) return home
  const items = rawItems.filter((item): item is AssistantProjectionItem => typeof item === 'object' && item !== null)
  const risks = items.filter(item => item.kind === 'risk' && typeof item.id === 'number' && typeof item.title === 'string').map(item => ({
    id: item.id, title: item.title,
    ...(typeof item.code === 'string' ? { risk_code: item.code } : {}),
    ...(typeof item.project === 'string' ? { project_name: item.project } : {}),
    ...(typeof item.owner === 'string' ? { handler_name: item.owner } : {}),
    ...(typeof item.deadline === 'string' ? { deadline: item.deadline } : {}),
    ...(typeof item.status === 'string' ? { status: item.status } : {}),
  }))
  const tasks = items.filter(item => item.kind === 'task' && typeof item.id === 'number' && typeof item.title === 'string').map(item => ({
    id: item.id, name: item.title,
    ...(typeof item.code === 'string' ? { code: item.code } : {}),
    ...(typeof item.project === 'string' ? { project_name: item.project } : {}),
    ...(typeof item.owner === 'string' ? { owner_name: item.owner } : {}),
    ...(typeof item.deadline === 'string' ? { plan_end: item.deadline } : {}),
    ...(typeof item.status === 'string' ? { status: item.status } : {}),
  }))
  return {
    ...home,
    ...(home.risks === undefined ? { risks } : {}),
    ...(home.my_tasks === undefined ? { my_tasks: tasks } : {}),
  }
}
