/** 对话读取按当前契约校验，拒绝越界请求，并明确分页与裁剪。 */
import { expect, it, vi } from 'vitest'
import { describeEntry, loadQueryCatalog, searchCatalog, searchDataResources } from '../src/query/catalog.ts'
import { boundedResult, executeQuery } from '../src/query/execute.ts'

export const readPath = '/api/v1/hangyu/manufacturing/records'
export const document = { paths: {
  [readPath]: { get: { operationId: 'records', summary: '查询物料设备知识',
    description: '关键词筛选模拟数据', 'x-hangyu-query': true,
    parameters: [
      { name: 'domain', in: 'query', required: true, schema: { $ref: '#/components/schemas/Domain' } },
      { name: 'page_size', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } },
      { name: 'q', in: 'query', schema: { anyOf: [{ type: 'string', maxLength: 120 }, { type: 'null' }] } },
    ], responses: { 200: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Result' } } } } } } },
  '/api/v1/hangyu/delete': { post: { 'x-hangyu-query': true } },
  '/api/v1/hangyu/unmarked': { get: { operationId: 'unmarked' } },
  'https://evil.test/data': { get: { operationId: 'external', 'x-hangyu-query': true } },
}, components: { schemas: { Domain: { type: 'string', enum: ['materials', 'knowledge'] },
  Result: { type: 'object', properties: { data_kind: { const: 'simulation' } } } } } }
const signal = new AbortController().signal
export const evidence = { data_kind: 'simulation', dataset_code: 'hangyu-manufacturing-prototype',
  dataset_version: 1, as_of_at: '2026-12-02T00:00:00Z', page: 1, page_size: 1, total: 2,
  items: [{ material_id: 'MAT-KIT-06', variance: -110 }] }

it('从实时契约检索和读取引用定义，仅收录明确登记的业务 GET', async () => {
  const request = vi.fn<typeof fetch>(async () => Response.json(document))
  const catalog = await loadQueryCatalog(signal, request)
  expect(catalog.entries).toHaveLength(1)
  expect(searchCatalog(catalog, '物料')[0]?.path).toBe(readPath)
  expect(describeEntry(catalog.entries[0]!, catalog)).toMatchObject({ schemas: { Domain: { enum: ['materials', 'knowledge'] } } })
  await loadQueryCatalog(signal, request)
  expect(request).toHaveBeenCalledTimes(2)
})

it('执行器拒绝未知路径、参数、枚举和超界分页，拒绝时不发业务请求', async () => {
  const request = vi.fn<typeof fetch>(async () => Response.json(document))
  const catalog = await loadQueryCatalog(signal, request)
  for (const [path, params] of [[readPath, { domain: 'private' }], [readPath, { domain: 'materials', page_size: 100 }],
    [readPath, { domain: 'materials', token: 'x' }], ['/api/v1/hangyu/delete', {}], [readPath, {}]] as const) {
    await expect(executeQuery(catalog, path, params, 20, signal, request)).rejects.toThrow()
  }
  expect(request).toHaveBeenCalledTimes(1)
})

it('查询结果带证据、时间和分页标识，完整工具输出遵守 UTF-8 字节上限', async () => {
  const request = vi.fn<typeof fetch>(async input => Response.json((input as URL).pathname === '/openapi.json' ? document : evidence))
  const catalog = await loadQueryCatalog(signal, request)
  const text = await executeQuery(catalog, readPath, { domain: 'materials', q: 'MAT-KIT-06', page_size: 1 }, 20, signal, request)
  expect(JSON.parse(text)).toMatchObject({ data_kind: 'simulation', complete: false,
    data: { items: [{ material_id: 'MAT-KIT-06', variance: -110 }] } })
  expect(request.mock.calls[1]?.[1]).toMatchObject({ method: 'GET', redirect: 'error' })
  const oversized = boundedResult({ detail: '中'.repeat(48000) })
  expect(Buffer.byteLength(oversized)).toBeLessThanOrEqual(48000)
  expect(JSON.parse(oversized)).toMatchObject({ complete: false, data: null })
  expect(Buffer.byteLength(boundedResult({}, 20, { source: '中'.repeat(48000) }))).toBeLessThanOrEqual(48000)
})

it('参考库查询允许未知源时间和版本，但明确区分于航宇模拟场景', async () => {
  const reference = { ...evidence, data_kind: 'reference_copy', dataset_code: 'hangyu-reference-copy',
    dataset_version: null, as_of_at: null, source_scope: '复制参考数据，尚未映射航宇' }
  const request = vi.fn<typeof fetch>(async input => Response.json((input as URL).pathname === '/openapi.json' ? document : reference))
  const catalog = await loadQueryCatalog(signal, request)
  const text = await executeQuery(catalog, readPath, { domain: 'materials' }, 20, signal, request)
  expect(JSON.parse(text)).toMatchObject({ data_kind: 'reference_copy', as_of_at: null, dataset_version: null,
    source_scope: '复制参考数据，尚未映射航宇' })
})

it('全库查询保留来源待核标记，不能自动认定实际实绩', async () => {
  const records = { ...evidence, data_kind: 'database_records', dataset_code: 'hangyu-database',
    dataset_version: null, as_of_at: null, source_scope: '库内记录，来源待核' }
  const request = vi.fn<typeof fetch>(async input => Response.json((input as URL).pathname === '/openapi.json' ? document : records))
  const catalog = await loadQueryCatalog(signal, request)
  const result = JSON.parse(await executeQuery(catalog, readPath, { domain: 'materials' }, 20, signal, request)) as Record<string, unknown>
  expect(result).toMatchObject({ data_kind: 'database_records', as_of_at: null, dataset_version: null })
  expect(result.guidance).toContain('不能自动认定航宇实绩')
})

it('后台未登记全库目录时不追加请求，登记后可读取对应业务表', async () => {
  const request = vi.fn<typeof fetch>(async () => Response.json(document))
  const catalog = await loadQueryCatalog(signal, request)
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(async () => Response.json({ total: 1,
    items: [{ resource: 'qwh_quality_records', description: '质量记录', queryable: true }] })))
  try {
    expect(await searchDataResources(catalog, '质量', 0, signal)).toBeUndefined()
    expect(fetch).not.toHaveBeenCalled()
    const extended = { ...catalog, entries: [...catalog.entries,
      { ...catalog.entries[0]!, path: '/api/v1/hangyu/data/catalog' }] }
    expect(await searchDataResources(extended, '质量', 0, signal)).toMatchObject({ total: 1,
      resources: [{ resource: 'qwh_quality_records' }], query_path: '/api/v1/hangyu/data/rows' })
  } finally { vi.unstubAllGlobals() }
})
