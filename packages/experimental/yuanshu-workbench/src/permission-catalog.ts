/** 后台权限树接口收紧（返回 403 等）时的权限目录回退：读取本人角色明细，聚合出带中文名称的权限树。
 * 仅依赖后台通用 JSON 结构，不做任何展示逻辑；空结果返回 undefined，由调用方决定降级行为。 */
import { field } from './business-forms/model.ts'

/** 权限目录节点：与客户端 PermissionNode 契约对齐（name 必填、code 可空、children 递归）。 */
export interface PermissionCatalogNode {
  readonly id?: number
  readonly code: string
  readonly name: string
  readonly children: readonly PermissionCatalogNode[]
}

/** 角色明细里的单条权限定义：id、编码、中文名称与父项 id。 */
interface PermissionDefinition {
  readonly id: number
  readonly code: string
  readonly name: string
  readonly parentId: number
}

/** 单角色明细读取上限：防御异常响应导致宿主内存膨胀。 */
const MAX_ROLE_PERMISSIONS = 4096
/** 本人角色数量上限：后台单租户角色规模远小于此值。 */
const MAX_ROLES = 32

/** 解析角色明细的 permissions 数组；名称缺失或 id 非法的条目丢弃。 */
function readDefinitions(source: unknown): readonly PermissionDefinition[] {
  if (!Array.isArray(source) || source.length > MAX_ROLE_PERMISSIONS) return []
  const list: PermissionDefinition[] = []
  for (const item of source) {
    const id = field(item, 'id')
    const name = field(item, 'name')
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) continue
    if (typeof name !== 'string' || name.trim() === '') continue
    const code = field(item, 'code')
    const parentId = field(item, 'parent_id')
    list.push({
      id,
      code: typeof code === 'string' ? code.trim() : '',
      name: name.trim(),
      // 父项 id 缺失或为 0 视作根；负数与非法值同样按根处理。
      parentId: typeof parentId === 'number' && Number.isSafeInteger(parentId) && parentId > 0 ? parentId : 0,
    })
  }
  return list
}

/** 树构建期的可变草稿节点：聚合完成后以只读契约返回。 */
interface CatalogNodeDraft {
  readonly id?: number
  readonly code: string
  readonly name: string
  readonly children: CatalogNodeDraft[]
}

/** 把扁平权限定义按 parent_id 聚合成树：父项在集合内的挂父项，否则挂根；同 id 只保留首条，保持后台返回顺序。 */
export function buildPermissionTree(definitions: readonly PermissionDefinition[]): readonly PermissionCatalogNode[] {
  const byId = new Map<number, CatalogNodeDraft>()
  for (const definition of definitions) {
    if (byId.has(definition.id)) continue
    byId.set(definition.id, { id: definition.id, code: definition.code, name: definition.name, children: [] })
  }
  const roots: CatalogNodeDraft[] = []
  const attached = new Set<number>()
  for (const definition of definitions) {
    // 重复 id 只挂载一次：节点在 map 里唯一，但定义列表可能多次出现。
    if (attached.has(definition.id)) continue
    const node = byId.get(definition.id)
    if (node === undefined) continue
    attached.add(definition.id)
    // 自引用或父项缺失的定义挂根，避免形成环导致节点丢失。
    const parent = definition.parentId !== definition.id ? byId.get(definition.parentId) : undefined
    if (parent === undefined) roots.push(node)
    else parent.children.push(node)
  }
  return roots
}

/** 读取本人角色明细并聚合权限目录：先取 user/me 的角色列表，再逐角色读取明细合并去重。
 * 任何一步失败都返回 undefined，不抛错——回退失败时调用方仍可走原始响应。 */
export async function loadRolePermissionCatalog(
  api: string,
  headers: Readonly<Record<string, string>>,
  signal: AbortSignal,
): Promise<readonly PermissionCatalogNode[] | undefined> {
  try {
    const me = await fetch(`${api}/api/v1/user/me`, { headers: { ...headers }, redirect: 'error', signal })
    if (!me.ok) return undefined
    const roles = field(field(await me.json(), 'data'), 'roles')
    if (!Array.isArray(roles)) return undefined
    const roleIds = roles
      .map(role => field(role, 'id'))
      .filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
      .slice(0, MAX_ROLES)
    const seen = new Set<number>()
    const definitions: PermissionDefinition[] = []
    for (const roleId of roleIds) {
      const detail = await fetch(`${api}/api/v1/roles/${roleId}`, { headers: { ...headers }, redirect: 'error', signal })
      if (!detail.ok) continue
      const permissions = field(field(await detail.json(), 'data'), 'permissions')
      for (const definition of readDefinitions(permissions)) {
        if (seen.has(definition.id)) continue
        seen.add(definition.id)
        definitions.push(definition)
      }
    }
    return definitions.length > 0 ? buildPermissionTree(definitions) : undefined
  } catch {
    return undefined
  }
}
