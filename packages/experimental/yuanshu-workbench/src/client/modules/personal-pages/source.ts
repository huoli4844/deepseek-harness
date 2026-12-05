/** 按已验证的租户和员工保存本机页面定义；主存储是宿主固定目录文件，浏览器存储只作迁移兜底。 */
import { normalizePersonalPages } from './validation.ts'
import type { PersonalPage } from './model.ts'

/** 通知同一窗口中的个人页重新读取。 */
export const personalPagesChanged = new EventTarget()

/** 宿主同源代理端点；与待办端点一致。 */
const BASE = '/yuanshu-workbench/personal-pages'

/** 浏览器兜底存储的键名；旧版本配置从这里迁移。 */
function key(account: string) {
  return 'dsh.yuanshu.personal-pages.v1.' + account
}

/** 组装请求头；缺少登录令牌时抛错。 */
function headers(): Headers {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw Object.assign(new Error('YuanShu login required'), { kind: 'login' })
  return new Headers({ authorization: `Bearer ${token}` })
}

/** 从浏览器兜底存储读取旧配置；损坏时视为空。 */
function readLocal(account: string): readonly PersonalPage[] {
  const raw = localStorage.getItem(key(account))
  if (raw === null) return []
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value) ? normalizePersonalPages(value) : []
  } catch {
    return []
  }
}

/** 写入浏览器兜底存储，作为宿主端点不可用时的离线后备。 */
function writeLocal(account: string, pages: readonly PersonalPage[]): void {
  try {
    localStorage.setItem(key(account), JSON.stringify(pages))
  } catch { /* 配额或隐私模式失败可忽略 */ }
}

/** 向宿主固定目录写入页面定义；失败抛错，由调用方转为存储错误。 */
async function putPages(account: string, pages: readonly PersonalPage[]): Promise<void> {
  const head = headers()
  head.set('content-type', 'application/json')
  const response = await fetch(`${BASE}/${encodeURIComponent(account)}`, {
    method: 'PUT', headers: head, body: JSON.stringify({ pages }),
  })
  if (!response.ok) throw new Error(`personal-pages ${String(response.status)}`)
}

/** 从宿主固定目录恢复页面；宿主无文件时迁移浏览器旧配置，端点不可用时退回浏览器数据。 */
export async function readPersonalPages(account: string): Promise<readonly PersonalPage[]> {
  const local = readLocal(account)
  try {
    const response = await fetch(`${BASE}/${encodeURIComponent(account)}`, { headers: headers() })
    if (!response.ok) throw new Error(`personal-pages ${String(response.status)}`)
    const payload = await response.json() as { data?: readonly unknown[] | null }
    if (Array.isArray(payload.data)) return normalizePersonalPages(payload.data)
    // 宿主还没有该账号的文件：把浏览器里的旧配置迁移落盘，下次不再依赖浏览器存储。
    if (local.length > 0) await putPages(account, local)
    return local
  } catch {
    return local
  }
}

/** 发布新页面；重名时返回 undefined，存储失败抛错。 */
export async function savePersonalPage(account: string, page: PersonalPage): Promise<readonly PersonalPage[] | undefined> {
  if (page.widgets.length === 0) throw new Error('Invalid personal page')
  const pages = await readPersonalPages(account)
  if (pages.some(item => item.id === page.id)) return pages
  if (pages.some(item => item.name.toLowerCase() === page.name.toLowerCase())) return undefined
  return writePages(account, [...pages, page])
}

/** 更新排序和显示配置，保留编辑期间从对话发布的新页面；重名时返回 false。 */
export async function savePersonalPageSettings(account: string, settings: readonly PersonalPage[]): Promise<boolean> {
  const current = await readPersonalPages(account)
  const byId = new Map(current.map(page => [page.id, page]))
  const ordered = settings.flatMap(({ id, name, hidden }) => {
    const page = byId.get(id)
    if (!page) return []
    byId.delete(id)
    return [{ ...page, name: name.trim(), hidden: hidden === true }]
  })
  const next = [...ordered, ...byId.values()]
  if (new Set(next.map(page => page.name.toLowerCase())).size !== next.length) return false
  await writePages(account, next)
  return true
}

/** 写入宿主固定目录并同步浏览器兜底，随后通知同窗口刷新。 */
/** 卸载一个已发布页面，返回剩余页面；目标不存在时返回 undefined。 */
export function removePersonalPage(account: string, id: string): Promise<readonly PersonalPage[] | undefined> {
  return readPersonalPages(account).then((pages) => {
    if (!pages.some(page => page.id === id)) return undefined
    return writePages(account, pages.filter(page => page.id !== id))
  })
}

/** 卸载全部已发布页面，返回空列表。 */
export function clearPersonalPages(account: string): Promise<readonly PersonalPage[]> {
  return writePages(account, [])
}

/** 写入已核对的个人页并通知当前界面刷新，供云端配置恢复复用。 */
export async function writePages(account: string, pages: readonly PersonalPage[]): Promise<readonly PersonalPage[]> {
  await putPages(account, pages)
  writeLocal(account, pages)
  personalPagesChanged.dispatchEvent(new Event('change'))
  return pages
}
