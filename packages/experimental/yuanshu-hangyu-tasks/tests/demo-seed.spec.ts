/** 模拟待办初始化验证：尊重已有清单，删除、修改和重启不重复补回。 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { HangyuTodoStore } from '../src/store.ts'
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

it('已有正式待办保留，格式异常不写入模拟数据', async () => {
  const path = await file()
  const normal = new HangyuTodoStore(path)
  await normal.add({ title: '已有事项', dueAt: null, note: null })
  expect((await new HangyuTodoStore(path, true).list()).map(item => item.title)).toEqual(['已有事项'])
  await writeFile(path, 'invalid', 'utf8')
  await expect(new HangyuTodoStore(path, true).list()).rejects.toThrow()
  expect(await readFile(path, 'utf8')).toBe('invalid')
})
