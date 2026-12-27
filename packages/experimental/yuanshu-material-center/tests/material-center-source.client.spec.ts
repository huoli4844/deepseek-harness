// @vitest-environment jsdom
/** 物资数据源验证分类非分页查询、业务集合完整读取、独立权限降级与取消，不连接业务服务。 */
import { afterEach, expect, it, vi } from 'vitest'
import { createMaterialCenterSource } from '../src/client/modules/material-center/source.ts'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear() })
it('分类只查询一次且不传未声明分页参数，其余资源完整翻页后发布', async () => {
  const read = vi.fn(async (resource: string, params: Readonly<Record<string, string>>) => {
    if (resource === 'material-categories') { expect(params).toEqual({}); return { items: [{ id: 1, code: 'A', name: '分类甲' }], total: 1 } }
    if (resource !== 'materials') return { items: [], total: 0 }
    const page = Number(params.page)
    return { total: 52, items: Array.from({ length: page === 1 ? 50 : 2 }, (_, i) => ({ id: (page - 1) * 50 + i + 1 })) }
  })
  const result = await createMaterialCenterSource(read)(new AbortController().signal)
  expect(result.materials.state).toBe('ready')
  if (result.materials.state === 'ready') expect(result.materials.rows).toHaveLength(52)
  expect(read.mock.calls.filter(([resource]) => resource === 'material-categories')).toHaveLength(1)
})
it('分类被裁剪、库存拒绝与到货失败分别保留状态，不把局部结果当完整集合', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const read = async (resource: string) => {
    if (resource === 'inventory') throw new BusinessReadError(403)
    if (resource === 'arrivals') throw new BusinessReadError(503)
    if (resource === 'material-categories') return { items: [{ id: 1 }], total: 2 }
    return { items: [], total: 0 }
  }
  const result = await createMaterialCenterSource(read)(new AbortController().signal)
  expect(result.inventory.state).toBe('denied')
  expect(result.arrivals.state).toBe('failure')
  expect(result['material-categories'].state).toBe('failure')
  expect(result.materials.state).toBe('ready')
})
it('取消后不发布，并在账号切换后拒绝旧租户的集合', async () => {
  const controller = new AbortController(); controller.abort()
  const read = vi.fn(async () => ({ items: [], total: 0 }))
  await expect(createMaterialCenterSource(read)(controller.signal)).rejects.toThrow()
  expect(read).not.toHaveBeenCalled()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  localStorage.setItem('workbench-client-token', 'test-token')
  localStorage.setItem('yuanshu-active-tenant', 'tenant-a')
  vi.stubGlobal('fetch', vi.fn(async (_path: string, init?: RequestInit) => {
    expect(init?.method).toBeUndefined()
    localStorage.setItem('yuanshu-active-tenant', 'tenant-b')
    return Response.json({ data: { items: [{ id: 1 }], total: 1 } })
  }))
  const result = await createMaterialCenterSource()(new AbortController().signal)
  expect(result.materials.state).toBe('failure')
  expect(result.inventory.state).toBe('failure')
})
