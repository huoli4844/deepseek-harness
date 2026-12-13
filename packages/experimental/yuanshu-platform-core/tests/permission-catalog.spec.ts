// @vitest-environment jsdom
/** 权限目录回退逻辑：角色明细聚合树、去重挂根，以及权限树接口被拒时宿主回退的整体行为。 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildPermissionTree, loadRolePermissionCatalog } from '../src/permission-catalog.ts'

afterEach(() => { vi.unstubAllGlobals() })

/** 构造后台通用 JSON 响应。 */
function jsonResponse(payload: unknown, ok = true, status = 200): Response {
  return { ok, status, json: async () => payload } as unknown as Response
}

describe('buildPermissionTree 扁平权限聚合', () => {
  it('按 parent_id 建立父子层级，父项在集合内的条目挂到父项 children', () => {
    const tree = buildPermissionTree([
      { id: 1, code: 'dap', name: '数据分析', parentId: 0 },
      { id: 2, code: 'dap:datasource:list', name: '查看数据源', parentId: 1 },
      { id: 3, code: 'dap:query:execute', name: '执行查询', parentId: 1 },
    ])
    expect(tree).toHaveLength(1)
    expect(tree[0]?.name).toBe('数据分析')
    expect(tree[0]?.children.map(child => child.name)).toEqual(['查看数据源', '执行查询'])
  })

  it('父项不在集合内或自引用的条目挂根，不丢节点也不形成环', () => {
    const tree = buildPermissionTree([
      { id: 7, code: 'orphan', name: '孤儿权限', parentId: 999 },
      { id: 8, code: 'self', name: '自引用权限', parentId: 8 },
    ])
    expect(tree.map(node => node.name)).toEqual(['孤儿权限', '自引用权限'])
  })

  it('同一 id 重复出现时只保留首条，避免 children 重复挂载', () => {
    const tree = buildPermissionTree([
      { id: 1, code: 'dap', name: '数据分析', parentId: 0 },
      { id: 1, code: 'dap', name: '数据分析副本', parentId: 0 },
    ])
    expect(tree).toHaveLength(1)
    expect(tree[0]?.name).toBe('数据分析')
  })
})

describe('loadRolePermissionCatalog 角色明细回退', () => {
  const headers = { authorization: 'Bearer t', accept: 'application/json' }

  it('权限树被拒（403）后经 user/me 与角色明细聚合出带中文名称的目录', async () => {
    const fetchMock = vi.fn(async (input: URL | string) => {
      const url = String(input)
      if (url.endsWith('/api/v1/user/me')) {
        return jsonResponse({ code: 200, data: { roles: [{ id: 51, code: 'shaoshi_admin' }, { id: 53, code: 'pm' }] } })
      }
      if (url.endsWith('/api/v1/roles/51')) {
        return jsonResponse({ code: 200, data: { permissions: [
          { id: 1, code: 'dap', name: '数据分析', parent_id: 0 },
          { id: 2, code: 'dap:query:execute', name: '执行查询', parent_id: 1 },
        ] } })
      }
      if (url.endsWith('/api/v1/roles/53')) {
        return jsonResponse({ code: 200, data: { permissions: [
          // 与角色 51 重复的 id 只保留首条；无 parent 的挂根。
          { id: 2, code: 'dap:query:execute', name: '重复条目', parent_id: 1 },
          { id: 9, code: 'meeting:view', name: '会议室查看', parent_id: 0 },
        ] } })
      }
      return jsonResponse({ code: 404 }, false, 404)
    })
    vi.stubGlobal('fetch', fetchMock)
    const catalog = await loadRolePermissionCatalog('https://api.example.com', headers, new AbortController().signal)
    expect(catalog).toHaveLength(2)
    const dap = catalog?.find(node => node.code === 'dap')
    expect(dap?.name).toBe('数据分析')
    expect(dap?.children.map(child => child.code)).toEqual(['dap:query:execute'])
    expect(catalog?.some(node => node.code === 'meeting:view')).toBe(true)
  })

  it('user/me 失败或无角色时返回 undefined，让调用方透传原始响应', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ code: 403 }, false, 403))
    vi.stubGlobal('fetch', fetchMock)
    const catalog = await loadRolePermissionCatalog('https://api.example.com', headers, new AbortController().signal)
    expect(catalog).toBeUndefined()
  })

  it('角色明细里名称缺失的权限条目被丢弃，全部无效时返回 undefined', async () => {
    const fetchMock = vi.fn(async (input: URL | string) => {
      const url = String(input)
      if (url.endsWith('/api/v1/user/me')) {
        return jsonResponse({ code: 200, data: { roles: [{ id: 51 }] } })
      }
      return jsonResponse({ code: 200, data: { permissions: [
        { id: 1, code: 'no-name', parent_id: 0 },
        { id: 'bad', name: '非法 id', parent_id: 0 },
      ] } })
    })
    vi.stubGlobal('fetch', fetchMock)
    const catalog = await loadRolePermissionCatalog('https://api.example.com', headers, new AbortController().signal)
    expect(catalog).toBeUndefined()
  })
})
