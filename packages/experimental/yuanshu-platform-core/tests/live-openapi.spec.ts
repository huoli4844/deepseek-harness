/** 验证实时读取解析、参数绑定、权限前置与五分钟目录复用。 */
import { afterEach, expect, it, vi } from 'vitest'
import { parseLiveReads, operationParams } from '../src/api-catalog/live.ts'
import { bindOperationPath, parsePathValues } from '../src/business-forms/operation-path.ts'
import { createSwaggerLookup } from '../src/plugins/yuanshu-equipment-intake/swagger-create-catalog.ts'
import { searchApiCatalog } from '../src/api-catalog/search.ts'

const path = '/api/v1/new-module/projects/{code}/records'
const operation = { operationId: 'readNewModule', summary: '查询新模块项目记录', tags: ['new-module'],
  'x-yuanshu-workbench-permission': 'new.records.read',
  parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string' } }],
  responses: { 200: { content: { 'application/json': { schema: { type: 'object' } } } } } }
afterEach(() => { vi.unstubAllGlobals() })
it('无需生成源码即可发现新的模块和路径参数，文件响应不能冒充 JSON 查询', () => {
  const doc = { paths: { [path]: { get: operation }, '/api/v1/files/download': { get: { ...operation,
    responses: { 200: { content: { 'application/octet-stream': {} } } } } } } }
  const reads = parseLiveReads(doc)
  expect(reads).toHaveLength(1)
  expect(reads[0]).toMatchObject({ operationId: 'readNewModule', permission: 'new.records.read' })
  expect(reads[0]?.params).toEqual([{ name: 'code', in: 'path', type: 'string', required: true, description: '' }])
})
it('父参数采用单段编码，缺失/未知/穿越均拒绝，不接受任意 URL', () => {
  const params = operationParams({}, {}, operation) ?? []
  const values = parsePathValues(path, params, { code: '项目 A' })
  expect(bindOperationPath(path, values)).toBe('/api/v1/new-module/projects/%E9%A1%B9%E7%9B%AE%20A/records')
  expect(() => parsePathValues(path, params, {})).toThrow('Missing')
  expect(() => parsePathValues(path, params, { code: '../other' })).toThrow('Invalid')
  expect(() => parsePathValues(path, params, { code: 'A', extra: 'B' })).toThrow('Invalid')
  expect(() => bindOperationPath('https://elsewhere.invalid', {})).toThrow('Invalid')
})
it('同源目录共享五分钟缓存，刷新后删除的路径不会从静态快照复活，动作分页可遍历', async () => {
  let doc = { paths: Object.fromEntries(Array.from({ length: 31 }, (_, index) => [`/api/v1/new-module/records${index}`, {
    get: { ...operation, operationId: `read${index}`, parameters: [] },
  }])) }
  const fetcher = vi.fn(async () => Response.json(doc))
  vi.stubGlobal('fetch', fetcher)
  const lookup = createSwaggerLookup('https://cloud.test', new AbortController().signal)
  expect(await lookup.reads()).toHaveLength(31)
  const first = await lookup.search('GET', 0, 12), second = await lookup.search('GET', 12, 12)
  expect(first.next_offset).toBe(12)
  expect(second.next_offset).toBe(24)
  expect(first.operations?.[0]?.path).not.toBe(second.operations?.[0]?.path)
  expect(fetcher).toHaveBeenCalledOnce()
  doc = { paths: {} }
  await lookup.refresh()
  expect(await lookup.reads()).toEqual([])
})
it('同名 path/query 以及缺少定义的路径参数不会悄悄复用值', () => {
  expect(operationParams({}, {}, { parameters: [...operation.parameters,
    { name: 'code', in: 'query', schema: { type: 'string' } }] })).toBeUndefined()
  expect(parseLiveReads({ paths: { [path]: { get: { ...operation, parameters: [] } } } })).toEqual([])
})
it('只读目录检索可继续后续页面，不局限前二十条', () => {
  const entries = parseLiveReads({ paths: Object.fromEntries(Array.from({ length: 40 }, (_, index) => [`/api/v1/new-module/${index}`, {
    get: { ...operation, operationId: `read${index}`, parameters: [] },
  }])) })
  expect(searchApiCatalog(entries, '', { offset: 20, limit: 20 })).toHaveLength(20)
  expect(searchApiCatalog(entries, '', { offset: 40, limit: 20 })).toEqual([])
})
