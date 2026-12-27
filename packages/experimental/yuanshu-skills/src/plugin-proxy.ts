/** 工作台插件后台接口的同源路径及方法白名单。 */
import type { SkillsProxyDecision } from './skills-proxy.ts'

const PREFIX = '/yuanshu-skills/workbench-plugins'
const ME_PREFIX = '/yuanshu-skills/me/workbench-plugins'
const DOWNLOAD = /^\/\d+\/versions\/\d+\/download$/u
const VERSION_UPLOAD = /^\/yuanshu-skills\/workbench-plugins\/\d+\/versions$/u
const ROUTES = [
  { pattern: /^$/u, methods: ['GET', 'POST'] },
  { pattern: /^\/\d+$/u, methods: ['GET', 'PUT', 'DELETE'] },
  { pattern: /^\/\d+\/tenant-settings$/u, methods: ['PUT'] },
  { pattern: /^\/\d+\/roles$/u, methods: ['GET', 'PUT'] },
  { pattern: /^\/\d+\/versions$/u, methods: ['POST'] },
  { pattern: /^\/\d+\/versions\/\d+$/u, methods: ['PUT', 'DELETE'] },
  { pattern: DOWNLOAD, methods: ['GET'] },
] as const

/** 判断是否需要长时间上传超时。 */
export function isPluginVersionUpload(pathname: string): boolean {
  return VERSION_UPLOAD.test(pathname)
}

/**
 * 解析管理接口，拒绝白名单外路径与方法。
 * @param pathname - 带同源前缀的路径。
 * @param method - 请求方法。
 * @returns 代理决策，未知路径返回 undefined。
 */
export function pluginProxyRoute(pathname: string, method: string): SkillsProxyDecision | undefined {
  if (pathname.startsWith(ME_PREFIX)) {
    const suffix = pathname.slice(ME_PREFIX.length)
    if (!DOWNLOAD.test(suffix)) return undefined
    if (method !== 'GET') return { type: 'method', allow: 'GET' }
    return { type: 'binary', remote: '/api/v1/me/workbench-plugins' + suffix }
  }
  if (!pathname.startsWith(PREFIX)) return undefined
  const suffix = pathname.slice(PREFIX.length)
  const route = ROUTES.find(item => item.pattern.test(suffix))
  if (route === undefined) return undefined
  if (!route.methods.some(allowed => allowed === method)) return { type: 'method', allow: route.methods.join(', ') }
  const remote = '/api/v1/workbench-plugins' + suffix
  if (method === 'GET') return DOWNLOAD.test(suffix) ? { type: 'binary', remote } : { type: 'read', remote }
  if (method === 'DELETE') return { type: 'delete', remote }
  if (method === 'POST' && suffix.endsWith('/versions')) return { type: 'upload', remote }
  return { type: 'write', remote }
}
