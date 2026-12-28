/** 校验只读目录的检索行为，使用内置小目录但不访问后台。 */
import { expect, it } from 'vitest'
import type { ApiCatalogEntry } from '../src/api-catalog/model.ts'
import { apiEntriesToWire, searchApiCatalog } from '../src/api-catalog/search.ts'

const entry = (path: string, summary: string, tag: string, params: ApiCatalogEntry['params'] = []): ApiCatalogEntry => ({
  path, summary, tag, params, fields: [],
})

const CATALOG: readonly ApiCatalogEntry[] = [
  entry('/api/v1/customers', '查询客户 / List customers', 'customers', [
    { name: 'keyword', in: 'query', type: 'string', required: false, description: '搜索关键词' },
  ]),
  ...Array.from({ length: 19 }, (_, index) => entry(
    `/api/v1/agent-runtime/items/${index}`,
    `Agent Runtime ${index}`,
    'agent-runtime',
  )),
]

it('目录只收录可结构化读取的 GET', () => {
  expect(CATALOG.length).toBe(20)
  const excluded = /(?:^|\/)(?:exports?|downloads?|templates?|stream)(?:\/|$)/iu
  expect(CATALOG.filter(item => excluded.test(item.path))).toEqual([])
  expect(CATALOG.every(item => item.path.startsWith('/api/v1/'))).toBe(true)
})

it('按业务词检索返回相关接口，并保持精简结构', () => {
  const hits = searchApiCatalog(CATALOG, '客户')
  expect(hits.length).toBeGreaterThan(0)
  expect(hits.some(item => item.path.includes('customers') || item.summary.includes('客户'))).toBe(true)
  const wire = apiEntriesToWire(hits.slice(0, 1))
  expect(wire).toHaveLength(1)
  expect(JSON.stringify(wire)).toContain('/api/v1/')
  expect(JSON.stringify(wire)).toContain('"params"')
})

it('按模块过滤并限制返回条数', () => {
  const hits = searchApiCatalog(CATALOG, '', { tag: 'agent-runtime', limit: 3 })
  expect(hits).toHaveLength(3)
  expect(hits.every(item => item.tag === 'agent-runtime')).toBe(true)
  expect(searchApiCatalog(CATALOG, '', { limit: 500 })).toHaveLength(20)
})

it('没有匹配时返回空结果，不猜测接口', () => {
  expect(searchApiCatalog(CATALOG, 'qqqzzz')).toEqual([])
})
