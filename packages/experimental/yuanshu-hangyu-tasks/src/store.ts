/** 航宇待办本机存储；数据文件和少仕待办分目录保存。 */
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { demoTodoItems } from './demo-items.ts'
import {
  isHangyuTodoItem, normalizeHangyuTodoDueAt, normalizeHangyuTodoNote, splitPriority, priorityPatch,
  normalizeHangyuTodoTitle, type HangyuTodoDraft, type HangyuTodoItem, type HangyuTodoPatch,
} from './model.ts'

interface HangyuTodoFile {
  readonly version: number
  readonly demoInitialized?: boolean
  readonly items: readonly HangyuTodoItem[]
}

/** 独立待办读写；构造参数仅供测试注入临时文件。 */
export class HangyuTodoStore {
  private queue: Promise<unknown> = Promise.resolve()

  /** 创建航宇专用待办存储。 */
  constructor(private readonly file = defaultFile(), private readonly initializeDemo = false) {}

  /** 航宇清单按租户及员工分目录。 */
  static forOwner(key: string) { return new HangyuTodoStore(join(dirname(defaultFile()), key, 'todos.json'), true) }

  /** 按创建时间读取所有航宇待办。 */
  async list(): Promise<HangyuTodoItem[]> {
    return this.exclusive(async () => {
      let file = await this.read()
      if (this.initializeDemo && !file.demoInitialized) {
        // 仅为空清单补充用户要求的模拟事项，标记随文件持久化，删除后不再补回。
        file = { ...file, demoInitialized: true, items: file.items.length ? file.items : demoTodoItems() }
        await this.write(file)
      }
      return [...file.items].sort((left, right) => left.createdAt.localeCompare(right.createdAt))
    })
  }

  /** 新增待办；相同未完成标题和时间会复用现有条目。 */
  async add(draft: HangyuTodoDraft): Promise<HangyuTodoItem> {
    return this.exclusive(async () => {
      const { title, priority } = splitPriority(normalizeHangyuTodoTitle(draft.title))
      const dueAt = normalizeHangyuTodoDueAt(draft.dueAt)
      const note = normalizeHangyuTodoNote(draft.note)
      const file = await this.read()
      const existing = file.items.find(item => !item.done && item.title === title && item.dueAt === dueAt)
      if (existing !== undefined) return existing
      const now = new Date().toISOString()
      const item: HangyuTodoItem = {
        id: randomUUID(), title, dueAt, note, priority, ...priorityPatch(draft.priority),
        done: false, remindedAt: null, createdAt: now, updatedAt: now,
      }
      await this.write({ ...file, items: [...file.items, item] })
      return item
    })
  }

  /** 修改航宇待办。 */
  async update(id: string, patch: HangyuTodoPatch & { readonly reminded?: boolean }): Promise<HangyuTodoItem | undefined> {
    return this.exclusive(async () => {
      const file = await this.read()
      const index = file.items.findIndex(item => item.id === id)
      const current = file.items[index]
      if (current === undefined) return undefined
      const next = splitPriority(normalizeHangyuTodoTitle(patch.title ?? current.title))
      const updated: HangyuTodoItem = {
        ...current,
        title: next.title, priority: next.priority ?? current.priority ?? null, ...priorityPatch(patch.priority),
        dueAt: patch.dueAt === undefined ? current.dueAt : normalizeHangyuTodoDueAt(patch.dueAt),
        note: patch.note === undefined ? current.note : normalizeHangyuTodoNote(patch.note),
        done: patch.done === undefined ? current.done : patch.done,
        remindedAt: patch.reminded === true ? new Date().toISOString() : current.remindedAt,
        updatedAt: new Date().toISOString(),
      }
      const items = [...file.items]
      items[index] = updated
      await this.write({ ...file, items })
      return updated
    })
  }

  /** 删除航宇待办。 */
  async remove(id: string): Promise<boolean> {
    return this.exclusive(async () => {
      const file = await this.read()
      const items = file.items.filter(item => item.id !== id)
      if (items.length === file.items.length) return false
      await this.write({ ...file, items })
      return true
    })
  }

  private exclusive<T>(run: () => Promise<T>): Promise<T> {
    const next = this.queue.then(run, run)
    this.queue = next.catch(() => undefined)
    return next
  }

  private async read(): Promise<HangyuTodoFile> {
    try {
      const parsed: unknown = JSON.parse(await readFile(this.file, 'utf8'))
      if (typeof parsed !== 'object' || parsed === null || !('items' in parsed) || !Array.isArray(parsed.items)) {
        if (this.initializeDemo) throw new Error('本地待办文件格式异常，已保留原文件。')
        return { version: 1, items: [] }
      }
      return { version: 1, demoInitialized: 'demoInitialized' in parsed && parsed.demoInitialized === true,
        items: parsed.items.filter(isHangyuTodoItem).map((item) => {
          const clean = splitPriority(item.title)
          return { ...item, ...clean, priority: item.priority === undefined ? clean.priority : item.priority }
        }) }
    } catch (error) {
      if (this.initializeDemo && !(typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT')) throw error
      return { version: 1, items: [] }
    }
  }

  private async write(file: HangyuTodoFile): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true })
    const temporary = `${this.file}.${process.pid}.tmp`
    await writeFile(temporary, JSON.stringify(file, undefined, 2), 'utf8')
    await rename(temporary, this.file)
  }
}

function defaultFile(): string {
  const configured = process.env.DSH_HOME?.trim()
  const root = configured === undefined || configured === '' ? join(homedir(), '.dsh') : configured
  return join(root, 'yuanshu-hangyu', 'todos.json')
}
