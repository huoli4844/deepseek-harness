/** 模拟待办初始化验证：尊重已有清单，删除、修改和重启不重复补回。 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { HangyuTodoStore } from '../src/store.ts'
import { demoTodoItems, localizeDemoTodoItems } from '../src/demo-items.ts'
import { isHangyuTodoItem } from '../src/model.ts'

const directories: string[] = []
afterEach(async () => { await Promise.all(directories.splice(0).map(path => rm(path, { recursive: true, force: true }))) })
async function file() {
  const directory = await mkdtemp(join(tmpdir(), 'hangyu-demo-'))
  directories.push(directory)
  return join(directory, 'todos.json')
}

it('空清单只生成八条来源明确的模拟待办，修改与清空后重启不补回', async () => {
  const path = await file()
  const store = new HangyuTodoStore(path, true)
  const [items, second] = await Promise.all([store.list(), store.list()])
  expect(items).toHaveLength(8)
  expect(second).toEqual(items)
  expect(items.every(item => isHangyuTodoItem(item) && item.title.includes('模拟') && item.note?.includes('资料包'))).toBe(true)
  const first = items[0]!
  await store.update(first.id, { title: '已修改的模拟事项', done: true })
  expect((await new HangyuTodoStore(path, true).list())[0]?.title).toBe('已修改的模拟事项')
  for (const item of items) await store.remove(item.id)
  expect(await new HangyuTodoStore(path, true).list()).toEqual([])
})

it('模拟待办按当前语言映射，已持久化的中文模拟项无需迁移即可显示英文', () => {
  const zh = demoTodoItems()
  const en = demoTodoItems('en')
  expect(en).toHaveLength(8)
  expect(en.every((item, index) => item.id === zh[index]?.id && item.priority === zh[index]?.priority
    && item.dueAt === zh[index]?.dueAt && item.title.startsWith('[Demo] ') && !/[\u4e00-\u9fff]/u.test(item.title))).toBe(true)
  expect(en.every(item => !/[\u4e00-\u9fff]/u.test(item.note ?? ''))).toBe(true)
  expect(localizeDemoTodoItems(zh, 'en')).toEqual(en)
  expect(localizeDemoTodoItems(en, 'zh')).toEqual(zh)
  expect(localizeDemoTodoItems(zh, 'zh')).toEqual(zh)
})

it('模拟待办只映射未被员工改动的标题和备注，非模拟事项不受语言影响', () => {
  const [first, second] = demoTodoItems('en')
  const edited = { ...first!, title: '自定义标题' }
  const custom = { ...second!, id: 'custom-id' }
  const result = localizeDemoTodoItems([edited, custom], 'zh')
  expect(result[0]?.title).toBe('自定义标题')
  expect(result[0]?.note).toBe(demoTodoItems('zh')[0]?.note)
  expect(result[1]).toEqual(custom)
})

it('已有正式待办保留，格式异常不写入模拟数据', async () => {
  const path = await file()
  const normal = new HangyuTodoStore(path)
  await normal.add({ title: '已有事项', dueAt: null, note: null })
  expect((await new HangyuTodoStore(path, true).list()).map(item => item.title)).toEqual(['已有事项'])
  await writeFile(path, 'invalid', 'utf8')
  await expect(new HangyuTodoStore(path, true).list()).rejects.toThrow()
  expect(await readFile(path, 'utf8')).toBe('invalid')
})
