/** 航宇待办存储测试：确认不同插件目录的数据互相隔离。 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { HangyuTodoStore } from '../src/store.ts'
import { splitPriority, priorityPatch } from '../src/model.ts'

it('名称中的明确优先级独立保存，不误删正文，支持修改和清除', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'yuanshu-hangyu-tasks-'))
  directories.push(directory)
  const store = new HangyuTodoStore(join(directory, 'todos.json'))
  const row = await store.add({ title: '【高优先级】高温检测', dueAt: null, note: null })
  expect(row).toMatchObject({ title: '高温检测', priority: '高' })
  expect(splitPriority('高温检测（优先级：低）')).toEqual({ title: '高温检测', priority: '低' })
  expect(splitPriority('提高优先级控制精度').priority).toBeNull()
  expect(splitPriority('【P0·交付】跟进')).toEqual({ title: '【交付】跟进', priority: 'P0' })
  await store.update(row.id, { priority: '中' })
  expect((await store.list())[0]?.priority).toBe('中')
  expect(await store.update(row.id, { priority: null })).toMatchObject({ priority: null })
  expect(() => priorityPatch('未知')).toThrow()
})

const directories: string[] = []
afterEach(async () => {
  await Promise.all(directories.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

it('航宇与少仕各自的待办文件互不读取', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'yuanshu-hangyu-tasks-'))
  directories.push(directory)
  const hangyu = new HangyuTodoStore(join(directory, 'yuanshu-hangyu', 'todos.json'))
  const shaoshi = new HangyuTodoStore(join(directory, 'yuanshu-workbench', 'todos.json'))
  await hangyu.add({ title: '航宇待办', dueAt: null, note: null })
  expect((await hangyu.list()).map(item => item.title)).toEqual(['航宇待办'])
  expect(await shaoshi.list()).toEqual([])
})

it('重复未完成条目复用标识，完成后允许重新添加', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'yuanshu-hangyu-tasks-'))
  directories.push(directory)
  const store = new HangyuTodoStore(join(directory, 'todos.json'))
  const original = await store.add({ title: '确认航宇交付计划', dueAt: null, note: null })
  const duplicate = await store.add({ title: '确认航宇交付计划', dueAt: null, note: null })
  expect(duplicate.id).toBe(original.id)
  await store.update(original.id, { done: true })
  expect((await store.add({ title: '确认航宇交付计划', dueAt: null, note: null })).id).not.toBe(original.id)
})
