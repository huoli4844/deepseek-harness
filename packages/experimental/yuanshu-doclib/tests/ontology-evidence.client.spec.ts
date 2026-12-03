// @vitest-environment jsdom
/** 以单份文件验证条款漂移和只读接口试查边界。 */
import { webcrypto } from 'node:crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { digest, sampleVersions, verifyClause } from '../src/client/ontology/editor/evidence-source.ts'

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it('单条核对区分原文、版本和租户变化', async () => {
  vi.stubGlobal('crypto', webcrypto)
  localStorage.setItem('workbench-client-token', 'test')
  localStorage.setItem('yuanshu-active-tenant', 'sample')
  let content = '须核对审批结论'
  let updated_at = '2026-12-01'
  const fetcher = vi.fn((url: string) => Response.json({ code: 200, data: url.endsWith('/reading')
    ? { paragraphs: [content] } : { document: { id: 1, updated_at } } }))
  vi.stubGlobal('fetch', fetcher)
  const clause = { path: '/paragraphs/0#1', hash: await digest(content), updatedAt: updated_at, tenant: 'sample' }
  const signal = new AbortController().signal
  expect(await verifyClause('1', clause, signal)).toBe('clauseOk')
  updated_at = '2026-12-02'
  expect(await verifyClause('1', clause, signal)).toBe('revisionChanged')
  content = '须补充审批'
  expect(await verifyClause('1', clause, signal)).toBe('clauseChanged')
  fetcher.mockClear()
  localStorage.setItem('yuanshu-active-tenant', 'other')
  expect(await verifyClause('1', clause, signal)).toBe('tenantChanged')
  expect(fetcher).not.toHaveBeenCalled()
})

it('只发送一个样例 GET，拒绝无效标识、业务错误及缺失字段', async () => {
  localStorage.setItem('workbench-client-token', 'test')
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ code: 200, data: { items: [], total: 0 } }))
    .mockResolvedValueOnce(Response.json({ code: 403, data: { items: [], total: 0 } }))
    .mockResolvedValueOnce(Response.json({ code: 200, data: {} }))
  vi.stubGlobal('fetch', fetcher)
  const signal = new AbortController().signal
  await expect(sampleVersions('../other', 'total', signal)).rejects.toThrow()
  expect(fetcher).not.toHaveBeenCalled()
  expect(await sampleVersions('7', 'total', signal)).toBe('0')
  expect(fetcher.mock.calls[0]?.[0]).toBe('/yuanshu-doclib/controlled-documents/7/versions')
  await expect(sampleVersions('7', 'items', signal)).rejects.toMatchObject({ status: 403 })
  await expect(sampleVersions('7', 'total', signal)).rejects.toThrow('schema')
})
