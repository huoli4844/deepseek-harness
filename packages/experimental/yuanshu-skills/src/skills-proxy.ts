/** 元枢市场后台路由映射：限定路径与方法，不访问网络。 */

import { pluginProxyRoute } from './plugin-proxy.ts'

/** 技能 ID：元枢生成，字母数字、下划线、连字符与点号。 */
const SKILL_ID = /^\/yuanshu-skills\/skills\/([A-Za-z0-9._-]+)\/(export-package|package)$/u
/** 后台技能管理路径中的技能标识。 */
const SKILL_ADMIN_ID = /^\/yuanshu-skills\/skills\/([A-Za-z0-9._-]+)$/u
/** 后台字典编码，只包含字母、数字与下划线。 */
const DICT_CODE = /^\/yuanshu-skills\/dicts\/([A-Za-z0-9_]+)$/u
/** 后台智能体业务编码，与智能体包接口保持一致。 */
const AGENT_CODE = /^\/yuanshu-skills\/agents\/([a-z][a-z0-9-]{1,80})$/u

/** 路由决策：转发类别与方法约束。 */
export type SkillsProxyDecision =
  | { readonly type: 'read'; readonly remote: string }
  | { readonly type: 'binary'; readonly remote: string }
  | { readonly type: 'write'; readonly remote: string }
  | { readonly type: 'upload'; readonly remote: string }
  | { readonly type: 'delete'; readonly remote: string }
  | { readonly type: 'method'; readonly allow: string }

/** 只读列表路由。 */
const LIST_ROUTES: Readonly<Record<string, string>> = {
  '/yuanshu-skills/skills': '/api/v1/skills',
  '/yuanshu-skills/skill-sources': '/api/v1/skill-sources',
  '/yuanshu-skills/skill-packages': '/api/v1/skill-packages',
  '/yuanshu-skills/tenants': '/api/v1/tenants',
  '/yuanshu-skills/user-tenants': '/api/v1/user/tenants',
  '/yuanshu-skills/roles/all': '/api/v1/roles/all',
}

/**
 * 解析技能市场代理路径与请求方法。
 * 列表与字典只允许 GET；技能详情允许 GET、更新 PUT 与删除 DELETE；安装来源与导入包只允许 POST；导出包返回二进制；智能体保留保存与删除写入口。
 * 未知路径返回 undefined，已知路径但方法不匹配返回 method 决策。
 * @param pathname - 同源请求路径。
 * @param method - HTTP 方法。
 * @returns 转发决策。
 */
export function skillsProxyRoute(pathname: string, method: string): SkillsProxyDecision | undefined {
  const plugin = pluginProxyRoute(pathname, method)
  if (plugin !== undefined) return plugin
  const skill = SKILL_ID.exec(pathname)
  if (skill !== null) {
    if (method !== 'GET') return { type: 'method', allow: 'GET' }
    const id = skill[1] ?? ''
    return {
      type: 'binary',
      remote: skill[2] === 'export-package'
        ? `/api/v1/skills/${id}/export-package`
        : `/api/v1/client/skills/${id}/package`,
    }
  }
  if (pathname === '/yuanshu-skills/skills/install-from-source') {
    if (method !== 'POST') return { type: 'method', allow: 'POST' }
    return { type: 'write', remote: '/api/v1/skills/install-from-source' }
  }
  if (pathname === '/yuanshu-skills/skills/import-package') {
    if (method !== 'POST') return { type: 'method', allow: 'POST' }
    return { type: 'upload', remote: '/api/v1/skills/import-package' }
  }
  const skillAdmin = SKILL_ADMIN_ID.exec(pathname)
  if (skillAdmin !== null) {
    const remote = `/api/v1/skills/${skillAdmin[1] ?? ''}`
    if (method === 'GET') return { type: 'read', remote }
    if (method === 'PUT') return { type: 'write', remote }
    if (method === 'DELETE') return { type: 'delete', remote }
    return { type: 'method', allow: 'GET, PUT, DELETE' }
  }
  const dict = DICT_CODE.exec(pathname)
  if (dict !== null) {
    if (method !== 'GET') return { type: 'method', allow: 'GET' }
    return { type: 'read', remote: `/api/v1/dicts/${dict[1] ?? ''}` }
  }
  if (pathname === '/yuanshu-skills/agents') {
    if (method !== 'POST') return { type: 'method', allow: 'POST' }
    return { type: 'write', remote: '/api/v1/apps/deepseek-harness/agents' }
  }
  const agent = AGENT_CODE.exec(pathname)
  if (agent !== null) {
    if (method !== 'DELETE') return { type: 'method', allow: 'DELETE' }
    return { type: 'delete', remote: `/api/v1/apps/deepseek-harness/agents/${agent[1] ?? ''}` }
  }
  const target = LIST_ROUTES[pathname]
  if (target === undefined) return undefined
  if (method !== 'GET') return { type: 'method', allow: 'GET' }
  return { type: 'read', remote: target }
}
