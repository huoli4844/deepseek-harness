/** 对话工具：把整理好的待办写入本机清单，供「我的任务」页展示与提醒。 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { normalizeTodoDueAt, normalizeTodoNote, normalizeTodoTitle } from './model.ts'
import type { TodoStore } from './store.ts'
import { hostLanguage, localized, registerLocalizedTools, type HostLanguage } from '../host-locale.ts'

function todoTools(scope: Context, forOwner: (key: string) => TodoStore, language: HostLanguage) {
  const t = (zh: string, en: string): string => localized(language, zh, en)
  const output = { schema: { type: 'string' as const }, render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }] }
  return [
    defineTool({
      name: 'yuanshu_todo_list',
      description: t('读取本机待办清单。整理待办前先调用一次，避免重复添加已有事项。',
        'Read the local to-do list. Call once before organizing to-dos to avoid adding existing items again.'),
      parameters: {},
      output,
      async execute(_args, exec) {
        const lang = hostLanguage(scope)
        assertMainSession(exec.agent, lang)
        const store = forOwner(scope.yuanshuTodoIdentity.session(exec.agent.session, 'standard'))
        const items = await store.list()
        return JSON.stringify(items.filter(item => !item.done).map(toWire))
      },
    }),

    defineTool({
      name: 'yuanshu_todo_add',
      description: t('向本机待办清单新增一条待办。仅在员工确认整理结果后调用；同一标题与时间重复调用会复用已有条目。',
        'Add one to-do to the local to-do list. Call only after the employee confirms the organized result; repeated calls with the same title and time reuse the existing item.'),
      parameters: {
        title: { type: 'string', description: t('待办内容，一句话，最多 120 个字符。', 'To-do content, one sentence, at most 120 characters.') },
        dueAt: { type: 'string', description: t('时间节点，ISO 8601 且带 +08:00 偏移，例如 2026-11-28T15:00:00+08:00；没有时间节点时省略。',
          'Due time in ISO 8601 with a +08:00 offset, for example 2026-11-28T15:00:00+08:00; omit when there is no due time.') },
        note: { type: 'string', description: t('补充说明或来源，最多 500 个字符；没有时省略。',
          'Additional note or source, at most 500 characters; omit when none.') },
      },
      output,
      async execute(args, exec) {
        const lang = hostLanguage(scope)
        assertMainSession(exec.agent, lang)
        const store = forOwner(scope.yuanshuTodoIdentity.session(exec.agent.session, 'standard'))
        const item = await store.add({
          title: normalizeTodoTitle(args.title),
          dueAt: normalizeTodoDueAt(args.dueAt),
          note: normalizeTodoNote(args.note),
        })
        return JSON.stringify(toWire(item))
      },
    }),

    defineTool({
      name: 'yuanshu_todo_complete',
      description: t('把一条待办标记为已完成。员工说“做完了/完成了”且能确定是哪一条时调用。',
        'Mark a to-do as done. Call when the employee says it is finished or completed and the item can be identified.'),
      parameters: {
        id: { type: 'string', description: t('待办标识，来自 yuanshu_todo_list 的结果。', 'To-do identifier from the yuanshu_todo_list result.') },
      },
      output,
      async execute(args, exec) {
        const lang = hostLanguage(scope)
        assertMainSession(exec.agent, lang)
        const store = forOwner(scope.yuanshuTodoIdentity.session(exec.agent.session, 'standard'))
        const updated = await store.update(args.id ?? '', { done: true })
        if (updated === undefined) throw new Error(localized(lang, '没有找到这条待办，请先读取待办清单', 'To-do not found; read the to-do list first'))
        return JSON.stringify(toWire(updated))
      },
    }),

    defineTool({
      name: 'yuanshu_todo_update',
      description: t('修改一条待办的内容、时间节点或说明。只传需要修改的字段。',
        'Modify a to-do\'s content, due time, or note. Pass only the fields to change.'),
      parameters: {
        id: { type: 'string', description: t('待办标识，来自 yuanshu_todo_list 的结果。', 'To-do identifier from the yuanshu_todo_list result.') },
        title: { type: 'string', description: t('新的待办内容，最多 120 个字符。', 'New to-do content, at most 120 characters.') },
        dueAt: { type: 'string', description: t('新的时间节点，ISO 8601 且带 +08:00 偏移；传空字符串表示清除。',
          'New due time in ISO 8601 with a +08:00 offset; pass an empty string to clear.') },
        note: { type: 'string', description: t('新的补充说明；传空字符串表示清除。', 'New note; pass an empty string to clear.') },
        done: { type: 'string', enum: ['true', 'false'], description: t('是否已完成。', 'Whether it is done.') },
      },
      output,
      async execute(args, exec) {
        const lang = hostLanguage(scope)
        assertMainSession(exec.agent, lang)
        const store = forOwner(scope.yuanshuTodoIdentity.session(exec.agent.session, 'standard'))
        const updated = await store.update(args.id ?? '', {
          ...(args.title === undefined ? {} : { title: args.title }),
          ...(args.dueAt === undefined ? {} : { dueAt: args.dueAt }),
          ...(args.note === undefined ? {} : { note: args.note }),
          ...(args.done === undefined ? {} : { done: args.done === 'true' }),
        })
        if (updated === undefined) throw new Error(localized(lang, '没有找到这条待办，请先读取待办清单', 'To-do not found; read the to-do list first'))
        return JSON.stringify(toWire(updated))
      },
    }),

    defineTool({
      name: 'yuanshu_todo_remove',
      description: t('删除一条待办。员工明确要求删除时调用。', 'Delete a to-do. Call when the employee explicitly asks to delete it.'),
      parameters: {
        id: { type: 'string', description: t('待办标识，来自 yuanshu_todo_list 的结果。', 'To-do identifier from the yuanshu_todo_list result.') },
      },
      output,
      async execute(args, exec) {
        const lang = hostLanguage(scope)
        assertMainSession(exec.agent, lang)
        const store = forOwner(scope.yuanshuTodoIdentity.session(exec.agent.session, 'standard'))
        if (!await store.remove(args.id ?? '')) throw new Error(localized(lang, '没有找到这条待办', 'To-do not found'))
        return localized(lang, '已删除', 'Deleted')
      },
    }),
  ]
}

/**
 * 注册待办工具；模型只在员工确认后调用。
 * @param ctx - 插件上下文。
 * @param forOwner - 本地待办存储。
 */
export function registerTodoTools(ctx: Context, forOwner: (key: string) => TodoStore): void {
  registerLocalizedTools(ctx, language => todoTools(ctx, forOwner, language).map(tool => ctx.tools.register(tool)))
}

/**
 * 只允许主会话调用；子代理没有员工确认上下文。
 * @param agent - 当前执行会话。
 * @param language - 当前 Host 语言。
 */
function assertMainSession(agent: Agent | undefined, language: HostLanguage): asserts agent is Agent {
  if (!agent || agent.session.header.origin === 'subagent') {
    throw new Error(localized(language, '请在员工对话中使用待办工具', 'Use to-do tools in an employee conversation'))
  }
}

/**
 * 工具输出用的精简结构。
 * @param item - 存储条目。
 * @returns 模型可读的字段集合。
 */
function toWire(item: {
  readonly id: string
  readonly title: string
  readonly dueAt: string | null
  readonly note: string | null
  readonly done: boolean
}): object {
  return { id: item.id, title: item.title, dueAt: item.dueAt, note: item.note, done: item.done }
}
