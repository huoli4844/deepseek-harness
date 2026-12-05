/** 本地能力库验证最新替换、回滚、重启复用和来源隔离；不写真实用户数据库。 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { CapabilityCatalogStore } from '../src/capability-catalog/store.ts'
import { mcpCapabilityEntries, restCapabilityEntries } from '../src/capability-catalog/projection.ts'

const stores: CapabilityCatalogStore[] = []
const dirs: string[] = []
afterEach(() => {
  for (const store of stores.splice(0)) store.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})
function open(path = ':memory:') { const store = new CapabilityCatalogStore(path); stores.push(store); return store }
const document = { paths: { '/api/v1/projects': { get: { operationId: 'projects', summary: '项目查询', tags: ['项目'],
  responses: { '200': { content: { 'application/json': { schema: { type: 'object' } } } } } } } } }
const snapshot = { checkedAt: 10, etag: 'v1', modified: null, document }
it('重启保留最新定义，刷新后删除已下线接口，不留历史版本', () => {
  const dir = mkdtempSync(join(tmpdir(), 'yuanshu-catalog-')); dirs.push(dir)
  const path = join(dir, 'capabilities.sqlite')
  const store = open(path)
  store.replace('rest:a', snapshot, restCapabilityEntries(document))
  stores.splice(stores.indexOf(store), 1); store.close()
  const reopened = open(path)
  expect(reopened.read('rest:a')).toEqual(snapshot)
  expect(reopened.entries('rest:a', '项目', 'GET')).toHaveLength(1)
  reopened.replace('rest:a', { ...snapshot, checkedAt: 20, document: { paths: {} } }, [])
  expect(reopened.entries('rest:a', '')).toEqual([])
  expect(reopened.read('rest:a')?.checkedAt).toBe(20)
})
it('失败事务保留完整旧目录；来源、方法和工具名称隔离且通配符不扩散', () => {
  const store = open()
  const entries = restCapabilityEntries(document)
  store.replace('rest:a', snapshot, entries)
  expect(() =>{  store.replace('rest:a', snapshot, [...entries, ...entries]) }).toThrow()
  expect(store.entries('rest:a', '项目')).toHaveLength(1)
  expect(store.entries('rest:a', '%')).toHaveLength(0)
  expect(store.entries('rest:a', '项目', 'POST')).toHaveLength(0)
  expect(store.entries('rest:b', '')).toHaveLength(0)
  store.replace('mcp:user1', { ...snapshot, document: null }, mcpCapabilityEntries([{ name: 'read_project', description: '查询项目', inputSchema: { type: 'object' } }]))
  expect(store.detail('mcp:user1', 'read_project')).toMatchObject({ name: 'read_project' })
  expect(store.entries('mcp:user2', '')).toEqual([])
  store.touch('rest:a', 100)
  expect(store.read('rest:a')).toEqual({ ...snapshot, checkedAt: 100 })
})
